package com.corner.pub.repository;

import com.corner.pub.model.RunClubCommunication;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RunClubCommunicationRepository extends JpaRepository<RunClubCommunication, Long> {
    @EntityGraph(attributePaths = "recipients")
    List<RunClubCommunication> findAllByOrderByIdDesc();
}
