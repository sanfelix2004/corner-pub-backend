package com.corner.pub.repository;

import com.corner.pub.model.RunnerAccount;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface RunnerAccountRepository extends JpaRepository<RunnerAccount, Long> {

    Optional<RunnerAccount> findByEmailIgnoreCase(String email);

    Optional<RunnerAccount> findByGoogleSub(String googleSub);

    Optional<RunnerAccount> findBySessionToken(String sessionToken);

    boolean existsByEmailIgnoreCase(String email);
}
