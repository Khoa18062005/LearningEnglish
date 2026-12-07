package com.dolvocab.app.service;

import com.dolvocab.app.repository.CategoryRepository;
import com.dolvocab.app.repository.NoteFolderRepository;
import com.dolvocab.app.repository.NoteListRepository;
import com.dolvocab.app.repository.VocabularyRepository;
import com.dolvocab.app.repository.WordFamilyRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * [INPUT] Trần dữ liệu mỗi tài khoản, chặn một tài khoản tạo dữ liệu vô hạn làm đầy MongoDB
 * (zdocument/input.md mục 7.7). Mức trần rộng hơn nhiều so với nhu cầu học thật.
 */
@Component
@RequiredArgsConstructor
public class UserQuota {

    public static final long MAX_NOTE_LISTS = 2_000;
    public static final long MAX_FOLDERS = 500;
    public static final long MAX_VOCABULARIES = 20_000;
    public static final long MAX_CATEGORIES = 500;
    public static final long MAX_WORD_FAMILIES = 5_000;

    private final NoteListRepository noteListRepository;
    private final NoteFolderRepository noteFolderRepository;
    private final VocabularyRepository vocabularyRepository;
    private final CategoryRepository categoryRepository;
    private final WordFamilyRepository wordFamilyRepository;

    public void checkNoteLists(String userId) {
        check(noteListRepository.countByUserId(userId), MAX_NOTE_LISTS, "danh sách");
    }

    public void checkFolders(String userId) {
        check(noteFolderRepository.countByUserId(userId), MAX_FOLDERS, "thư mục");
    }

    public void checkVocabularies(String userId) {
        check(vocabularyRepository.countByUserId(userId), MAX_VOCABULARIES, "từ vựng");
    }

    public void checkCategories(String userId) {
        check(categoryRepository.countByUserId(userId), MAX_CATEGORIES, "chủ đề");
    }

    public void checkWordFamilies(String userId) {
        check(wordFamilyRepository.countByUserId(userId), MAX_WORD_FAMILIES, "gia đình từ");
    }

    private static void check(long current, long max, String what) {
        if (current >= max) {
            throw new IllegalArgumentException("Tài khoản đã đạt giới hạn " + String.format("%,d", max).replace(',', '.')
                    + " " + what + ". Vui lòng xóa bớt trước khi tạo mới.");
        }
    }
}
