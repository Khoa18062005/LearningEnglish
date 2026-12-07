import { getCanonicalVoiceUrl } from './voiceEngine.js';

const phoneticCache = new Map();

function normalizeDictionaryPos(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'noun' || val === 'n') return 'n';
  if (val === 'verb' || val === 'v') return 'v';
  if (val === 'adjective' || val === 'adj') return 'adj';
  if (val === 'adverb' || val === 'adv') return 'adv';
  return '';
}

/**
 * Tra cứu phiên âm IPA và từ loại (POS) cho một từ đơn lẻ qua Free Dictionary API (fallback sang Datamuse).
 * Audio luôn chuẩn hóa về 1 nguồn giọng Mỹ duy nhất qua voiceEngine để đồng bộ giọng & âm lượng.
 */
export async function fetchSingleWordPhonetic(word) {
  const clean = (word || '').trim().toLowerCase();
  if (!clean) return { phonetic: '', audio: '', partOfSpeech: '', partOfSpeechList: [] };

  if (phoneticCache.has(clean)) {
    return phoneticCache.get(clean);
  }

  let foundPhonetic = '';
  const foundPosList = [];
  const pushPos = (raw) => {
    const norm = normalizeDictionaryPos(raw);
    if (norm && !foundPosList.includes(norm)) foundPosList.push(norm);
  };

  // 1. Thử Free Dictionary API để lấy phiên âm IPA chuẩn và danh sách từ loại (noun/verb/adj/adv)
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        for (const item of data) {
          if (!foundPhonetic) {
            if (item.phonetic && item.phonetic.trim()) {
              foundPhonetic = item.phonetic.trim();
            } else if (item.phonetics && item.phonetics.length > 0) {
              const withText = item.phonetics.find((p) => p.text && p.text.trim());
              if (withText) {
                foundPhonetic = withText.text.trim();
              }
            }
          }
          if (Array.isArray(item.meanings)) {
            for (const m of item.meanings) {
              pushPos(m?.partOfSpeech);
            }
          }
        }
      }
    }
  } catch {
    // tiếp tục fallback nếu lỗi mạng
  }

  // 2. Fallback sang Datamuse API nếu chưa tìm được IPA hoặc từ loại (md=rp trả cả IPA và POS tag n/v/adj/adv)
  if (!foundPhonetic || foundPosList.length === 0) {
    try {
      const dmRes = await fetch(`https://api.datamuse.com/words?sp=${encodeURIComponent(clean)}&qe=sp&md=rp&ipa=1`);
      if (dmRes.ok) {
        const dmData = await dmRes.json();
        if (Array.isArray(dmData) && dmData.length > 0) {
          const matched = dmData.find((d) => d.word.toLowerCase() === clean) || dmData[0];
          if (matched && matched.tags) {
            if (!foundPhonetic) {
              const ipaTag = matched.tags.find((t) => t.startsWith('ipa_pron:'));
              if (ipaTag) {
                const rawIpa = ipaTag.replace('ipa_pron:', '').trim();
                if (rawIpa) {
                  foundPhonetic = `/${rawIpa}/`;
                }
              }
            }
            for (const tag of matched.tags) {
              pushPos(tag);
            }
          }
        }
      }
    } catch {
      // bỏ qua fallback
    }
  }

  const result = {
    phonetic: foundPhonetic,
    audio: getCanonicalVoiceUrl(clean),
    partOfSpeech: foundPosList[0] || '',
    partOfSpeechList: foundPosList,
  };
  phoneticCache.set(clean, result);
  return result;
}

/**
 * Tra cứu phiên âm IPA và audio cho từ đơn hoặc cụm từ nhiều từ (có dấu cách như "sewing machine").
 * Tự động nhận diện dấu cách (space), tra cứu phiên âm cho từng từ riêng biệt và ghép lại có dấu cách:
 * ví dụ: "sewing machine" -> "/ˈsoʊ.ɪŋ məˈʃiːn/"
 */
export async function fetchPhoneticAndAudio(phrase) {
  const query = (phrase || '').trim();
  if (!query) return { phonetic: '', audio: '', partOfSpeech: '', partOfSpeechList: [] };

  const canonicalAudio = getCanonicalVoiceUrl(query);
  const tokens = query.split(/\s+/).filter(Boolean);

  // Nếu là từ đơn lẻ không chứa dấu cách
  if (tokens.length <= 1) {
    const single = await fetchSingleWordPhonetic(tokens[0] || query);
    return {
      phonetic: single.phonetic,
      audio: canonicalAudio,
      partOfSpeech: single.partOfSpeech || '',
      partOfSpeechList: single.partOfSpeechList || [],
    };
  }

  // Nếu là cụm từ gồm nhiều từ cách nhau bởi dấu cách (như "sewing machine")
  const tokenResults = await Promise.all(
    tokens.map((token) => fetchSingleWordPhonetic(token))
  );

  const cleanedIpaTokens = tokenResults.map((r) => {
    if (r && r.phonetic) {
      return r.phonetic.replace(/^[/[]+|[/\]]+$/g, '').trim();
    }
    return '';
  });

  let combinedPhonetic = '';
  const hasAnyPhonetic = cleanedIpaTokens.some(Boolean);
  if (hasAnyPhonetic) {
    // Ghép các từ phiên âm lại cách nhau bằng khoảng trắng (space)
    const finalTokens = cleanedIpaTokens.map((ipa, idx) => ipa || tokens[idx]);
    combinedPhonetic = `/${finalTokens.join(' ')}/`;
  }

  return {
    phonetic: combinedPhonetic,
    audio: canonicalAudio,
    partOfSpeech: '',
    partOfSpeechList: [],
  };
}
