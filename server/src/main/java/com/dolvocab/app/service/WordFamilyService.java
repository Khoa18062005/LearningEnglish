package com.dolvocab.app.service;

import com.dolvocab.app.dto.response.WordFamilyResponse;
import com.dolvocab.app.entity.User;
import com.dolvocab.app.entity.WordFamily;

import java.util.List;

public interface WordFamilyService {
    List<WordFamilyResponse> getAllWordFamilies();
    List<WordFamilyResponse> searchWordFamilies(String keyword);
    WordFamilyResponse getWordFamilyById(String id);
    WordFamily getOrCreateWordFamily(String rootWord, String description, User user);
    WordFamilyResponse createWordFamily(String rootWord, String description);
    WordFamilyResponse groupVocabsIntoWordFamily(String rootWord, String description, List<String> vocabIds);
    WordFamilyResponse updateWordFamily(String id, String rootWord, String description, List<String> memberOrder);
    void deleteWordFamily(String id);
}
