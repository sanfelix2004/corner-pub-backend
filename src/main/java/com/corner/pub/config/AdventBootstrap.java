package com.corner.pub.config;

import com.corner.pub.service.AdventService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * All'avvio crea i 23 slot del calendario Avvento per l'anno corrente (se mancanti).
 */
@Component
public class AdventBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdventBootstrap.class);

    private final AdventService adventService;

    public AdventBootstrap(AdventService adventService) {
        this.adventService = adventService;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            adventService.ensureCurrentYear();
            log.info("Calendario Avvento pronto per l'anno corrente");
        } catch (Exception e) {
            log.warn("AdventBootstrap: {}", e.getMessage());
        }
    }
}
