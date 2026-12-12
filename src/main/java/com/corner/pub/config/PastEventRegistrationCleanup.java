package com.corner.pub.config;

import com.corner.pub.service.EventRegistrationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Dopo la fine di un'occorrenza (es. All U Can Eat del venerdì) cancella
 * gli iscritti di quella data così la lista riparte pulita per la prossima.
 */
@Component
public class PastEventRegistrationCleanup {

    private static final Logger log = LoggerFactory.getLogger(PastEventRegistrationCleanup.class);

    private final EventRegistrationService registrationService;

    public PastEventRegistrationCleanup(EventRegistrationService registrationService) {
        this.registrationService = registrationService;
    }

    /** Ogni ora: reset iscritti delle date già terminate. */
    @Scheduled(cron = "0 5 * * * *", zone = "Europe/Rome")
    public void purgePastOccurrences() {
        int removed = registrationService.purgePastPubRegistrations();
        if (removed > 0) {
            log.info("Reset iscritti eventi passati: eliminate {} registrazioni", removed);
        }
    }
}
