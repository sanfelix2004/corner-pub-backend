package com.corner.pub.repository;

import com.corner.pub.model.AdventDay;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AdventDayRepository extends JpaRepository<AdventDay, Long> {

    List<AdventDay> findByAnnoOrderByGiornoAsc(int anno);

    Optional<AdventDay> findByAnnoAndGiorno(int anno, int giorno);

    long countByAnno(int anno);
}
