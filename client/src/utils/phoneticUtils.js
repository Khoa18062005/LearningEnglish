import { getCanonicalVoiceUrl } from './voiceEngine.js';

const phoneticCache = new Map();

/**
 * Tra cứu phiên âm IPA cho một từ đơn lẻ qua Free Dictionary API (fallback sang Datamuse).
 * Audio luôn chuẩn hóa về 1 nguồn giọng Mỹ duy nhất qua voiceEngine để đồng bộ giọng & âm lượng.
 */
export async function fetchSingleWordPhonetic(word) {
  const clean = (word || '').trim().toLowerCase();
  if (!clean) return { phonetic: '', audio: '' };

  if (phoneticCache.has(clean)) {
    return phoneticCache.get(clean);
  }

  let foundPhonetic = '';

  // 1. Thử Free Dictionary API để lấy phiên âm IPA chuẩn
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        for (const item of data) {
          if (item.phonetic && item.phonetic.trim()) {
            foundPhonetic = item.phonetic.trim();
            break;
          }
          if (item.phonetics && item.phonetics.length > 0) {
            const withText = item.phonetics.find((p) => p.text && p.text.trim());
            if (withText) {
              foundPhonetic = withText.text.trim();
              break;
            }
          }
        }
      }
    }
  } catch {
    // tiếp tục fallback nếu lỗi mạng
  }

  // 2. Fallback sang Datamuse API nếu chưa tìm được IPA
  if (!foundPhonetic) {
    try {
      const dmRes = await fetch(`https://api.datamuse.com/words?sp=${encodeURIComponent(clean)}&qe=sp&md=r&ipa=1`);
      if (dmRes.ok) {
        const dmData = await dmRes.json();
        if (Array.isArray(dmData) && dmData.length > 0) {
          const matched = dmData.find((d) => d.word.toLowerCase() === clean) || dmData[0];
          if (matched && matched.tags) {
            const ipaTag = matched.tags.find((t) => t.startsWith('ipa_pron:'));
            if (ipaTag) {
              const rawIpa = ipaTag.replace('ipa_pron:', '').trim();
              if (rawIpa) {
                foundPhonetic = `/${rawIpa}/`;
              }
            }
          }
        }
      }
    } catch {
      // bỏ qua fallback
    }
  }

  const result = { phonetic: foundPhonetic, audio: getCanonicalVoiceUrl(clean) };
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
  if (!query) return { phonetic: '', audio: '' };

  const canonicalAudio = getCanonicalVoiceUrl(query);
  const tokens = query.split(/\s+/).filter(Boolean);

  // Nếu là từ đơn lẻ không chứa dấu cách
  if (tokens.length <= 1) {
    const single = await fetchSingleWordPhonetic(tokens[0] || query);
    return {
      phonetic: single.phonetic,
      audio: canonicalAudio,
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
  };
}
