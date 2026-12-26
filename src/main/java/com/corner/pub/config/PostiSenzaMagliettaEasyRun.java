package com.corner.pub.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Apre una volta sola i 30 posti extra a 3 euro, senza maglietta, sulla Easy Run
 * del 3 gennaio 2027 (uscita 75), già esaurita a 70. Dopo la prima esecuzione il
 * campo non è più null: le modifiche fatte dallo staff non vengono sovrascritte.
 */
@Component
public class PostiSenzaMagliettaEasyRun implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(PostiSenzaMagliettaEasyRun.class);

    private final JdbcTemplate jdbc;

    public PostiSenzaMagliettaEasyRun(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            int rows = jdbc.update("""
                    UPDATE event
                    SET posti_senza_maglietta = 30, quota_senza_maglietta_euro = 3
                    WHERE id = 75
                      AND run_club = true
                      AND CAST(data AS date) = DATE '2027-01-03'
                      AND posti_senza_maglietta IS NULL
                    """);
            if (rows > 0) {
                log.info("Aperti 30 posti senza maglietta a 3 euro sull'uscita 75");
            }
        } catch (Exception e) {
            log.warn("PostiSenzaMagliettaEasyRun: {}", e.getMessage());
        }
    }
}
