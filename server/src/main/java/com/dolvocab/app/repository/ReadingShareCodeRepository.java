package com.dolvocab.app.repository;

import com.dolvocab.app.entity.ReadingShareCode;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface ReadingShareCodeRepository extends MongoRepository<ReadingShareCode, String> {

    Optional<ReadingShareCode> findFirstByOwnerUserIdAndPassageIdAndActiveTrue(String ownerUserId, String passageId);

    Optional<ReadingShareCode> findByCodeAndActiveTrue(String code);
}
