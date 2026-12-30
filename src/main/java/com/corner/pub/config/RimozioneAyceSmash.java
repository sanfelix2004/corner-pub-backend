package com.corner.pub.config;

import com.corner.pub.repository.EventRegistrationRepository;
import com.corner.pub.repository.EventRepository;
import com.corner.pub.repository.SpecialeRepository;
import com.corner.pub.service.EventService;
import com.corner.pub.service.SpecialeService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Toglie dal sito l'All You Can Eat Smash Burger: lo speciale 6 e l'evento 72
 * collegato. Riconosce i due record da id e titolo, quindi non tocca altri
 * eventi. Se qualcuno si è prenotato, l'evento viene chiuso ma non cancellato:
 * gli iscritti restano nel back office e lo staff può avvisarli.
 */
@Component
public class RimozioneAyceSmash implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(RimozioneAyceSmash.class);
    private static final long SPECIALE_ID = 6L;
    private static final long EVENTO_ID = 72L;

    private final SpecialeRepository speciali;
    private final EventRepository eventi;
    private final EventRegistrationRepository iscrizioni;
    private final SpecialeService specialeService;
    private final EventService eventService;

    public RimozioneAyceSmash(SpecialeRepository speciali, EventRepository eventi,
            EventRegistrationRepository iscrizioni, SpecialeService specialeService, EventService eventService) {
        this.speciali = speciali;
        this.eventi = eventi;
        this.iscrizioni = iscrizioni;
        this.specialeService = specialeService;
        this.eventService = eventService;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            speciali.findById(SPECIALE_ID).filter(s -> isAyce(s.getTitolo())).ifPresent(s -> {
                specialeService.delete(SPECIALE_ID);
                log.info("Speciale All You Can Eat rimosso");
            });
            eventi.findById(EVENTO_ID).filter(e -> isAyce(e.getTitolo())).ifPresent(e -> {
                if (iscrizioni.countByEventId(EVENTO_ID) == 0) {
                    eventService.deleteEvent(EVENTO_ID);
                    log.info("Evento All You Can Eat rimosso");
                } else {
                    LocalDate ieri = LocalDate.now(ZoneId.of("Europe/Rome")).minusDays(1);
                    if (e.getDataFine() == null || e.getDataFine().isAfter(ieri)) {
                        e.setDataFine(ieri);
                        eventi.save(e);
                        log.warn("Evento All You Can Eat chiuso ma non cancellato: ha iscritti da avvisare");
                    }
                }
            });
        } catch (Exception e) {
            log.warn("RimozioneAyceSmash: {}", e.getMessage());
        }
    }

    private static boolean isAyce(String titolo) {
        return titolo != null && titolo.toLowerCase().contains("all you can eat");
    }
}
