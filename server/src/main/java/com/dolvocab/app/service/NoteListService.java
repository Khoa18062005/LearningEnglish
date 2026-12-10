package com.dolvocab.app.service;

import com.dolvocab.app.dto.request.NoteListCreateRequest;
import com.dolvocab.app.dto.request.NoteListDeleteMode;
import com.dolvocab.app.dto.request.ReadingPassageRequest;
import com.dolvocab.app.dto.response.DeleteResultResponse;
import com.dolvocab.app.dto.response.NoteListResponse;
import com.dolvocab.app.dto.response.ReadingPassageResponse;
import com.dolvocab.app.entity.NoteList;
import com.dolvocab.app.entity.User;

import java.util.List;

public interface NoteListService {
    List<NoteListResponse> getAllNoteLists();
    NoteListResponse getNoteListById(String id);
    NoteListResponse createNoteList(NoteListCreateRequest request);
    NoteListResponse updateNoteList(String id, NoteListCreateRequest request);
    DeleteResultResponse deleteNoteList(String id, NoteListDeleteMode mode);
    void reorderNoteLists(List<String> listIds);
    NoteList getOrCreateNoteList(String identifier, String title, User user);
    ReadingPassageResponse addPassage(String listId, ReadingPassageRequest request);
    ReadingPassageResponse updatePassage(String listId, String passageId, ReadingPassageRequest request);
    void deletePassage(String listId, String passageId);
    void reorderPassages(String listId, List<String> passageIds);
}
