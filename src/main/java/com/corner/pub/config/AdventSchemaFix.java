package com.corner.pub.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Hibernate ddl-auto=update a volte non aggiunge bene i boolean NOT NULL su tabelle già esistenti.
 * Garantisce le colonne del test Avvento.
 */
@Component
@Order(1)
public class AdventSchemaFix implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdventSchemaFix.class);

    private final JdbcTemplate jdbc;

    public AdventSchemaFix(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            jdbc.execute("ALTER TABLE advent_settings ADD COLUMN IF NOT EXISTS test_attivo boolean NOT NULL DEFAULT false");
            jdbc.execute("ALTER TABLE advent_settings ADD COLUMN IF NOT EXISTS test_titolo varchar(120)");
            jdbc.execute("ALTER TABLE advent_settings ADD COLUMN IF NOT EXISTS test_premio varchar(180)");
            jdbc.execute("ALTER TABLE advent_settings ADD COLUMN IF NOT EXISTS test_descrizione varchar(1000)");
            jdbc.execute("ALTER TABLE advent_day ALTER COLUMN sconto TYPE varchar(180)");
            log.info("Schema Avvento verificato (colonne test ok)");
        } catch (Exception e) {
            log.warn("AdventSchemaFix: {}", e.getMessage());
        }
    }
}
