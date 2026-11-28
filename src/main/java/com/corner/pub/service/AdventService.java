package com.corner.pub.service;

import com.corner.pub.dto.request.AdventDayRequest;
import com.corner.pub.dto.request.AdventSettingsRequest;
import com.corner.pub.dto.response.AdventAdminResponse;
import com.corner.pub.dto.response.AdventDayResponse;
import com.corner.pub.exception.badrequest.BadRequestException;
import com.corner.pub.exception.resourcenotfound.ResourceNotFoundException;
import com.corner.pub.model.AdventDay;
import com.corner.pub.model.AdventSettings;
import com.corner.pub.repository.AdventDayRepository;
import com.corner.pub.repository.AdventSettingsRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Service
public class AdventService {

    public static final ZoneId ROME = ZoneId.of("Europe/Rome");
    public static final int FIRST_DAY = 1;
    public static final int LAST_DAY = 23;

    private final AdventDayRepository dayRepository;
    private final AdventSettingsRepository settingsRepository;

    public AdventService(AdventDayRepository dayRepository, AdventSettingsRepository settingsRepository) {
        this.dayRepository = dayRepository;
        this.settingsRepository = settingsRepository;
    }

    public LocalDate todayRome() {
        return LocalDate.now(ROME);
    }

    @Transactional
    public AdventAdminResponse getAdmin(Integer annoOverride) {
        AdventSettings settings = requireSettings();
        int anno = resolveAnno(annoOverride);
        ensureDays(anno);
        List<AdventDayResponse> giorni = dayRepository.findByAnnoOrderByGiornoAsc(anno).stream()
                .map(AdventDayResponse::new)
                .toList();
        return new AdventAdminResponse(settings.isAbilitato(), settings.getForzaGiorno(), anno, giorni);
    }

    @Transactional
    public AdventAdminResponse updateSettings(AdventSettingsRequest request) {
        AdventSettings settings = requireSettings();
        if (request.getAbilitato() != null) {
            settings.setAbilitato(request.getAbilitato());
        }
        if (request.getForzaGiorno() != null) {
            int day = request.getForzaGiorno();
            settings.setForzaGiorno(day <= 0 ? null : day);
        }
        settingsRepository.save(settings);
        return getAdmin(null);
    }

    @Transactional
    public AdventDayResponse updateDay(int anno, int giorno, AdventDayRequest request) {
        validateGiorno(giorno);
        ensureDays(anno);
        AdventDay day = dayRepository.findByAnnoAndGiorno(anno, giorno)
                .orElseThrow(() -> new ResourceNotFoundException("Giorno Avvento non trovato: " + giorno));
        if (request.getTitolo() != null) {
            day.setTitolo(blankToNull(request.getTitolo()));
        }
        if (request.getDescrizione() != null) {
            day.setDescrizione(blankToNull(request.getDescrizione()));
        }
        if (request.getSconto() != null) {
            day.setSconto(blankToNull(request.getSconto()));
        }
        if (request.getAttivo() != null) {
            day.setAttivo(request.getAttivo());
        }
        if (day.isAttivo() && (day.getSconto() == null || day.getSconto().isBlank())) {
            throw new BadRequestException("Per attivare il giorno " + giorno + " inserisci lo sconto/premio");
        }
        return new AdventDayResponse(dayRepository.save(day));
    }

    /**
     * Promo del giorno per il sito pubblico.
     * Vuoto se calendario disabilitato, fuori periodo, giorno non attivo o senza sconto.
     */
    @Transactional(readOnly = true)
    public Optional<AdventDayResponse> getTodayPromo() {
        AdventSettings settings = settingsRepository.findById(1L).orElse(null);
        if (settings == null || !settings.isAbilitato()) {
            return Optional.empty();
        }

        LocalDate today = todayRome();
        int anno = today.getYear();
        Integer giorno;

        if (settings.getForzaGiorno() != null
                && settings.getForzaGiorno() >= FIRST_DAY
                && settings.getForzaGiorno() <= LAST_DAY) {
            giorno = settings.getForzaGiorno();
        } else if (today.getMonthValue() == 12
                && today.getDayOfMonth() >= FIRST_DAY
                && today.getDayOfMonth() <= LAST_DAY) {
            giorno = today.getDayOfMonth();
        } else {
            return Optional.empty();
        }

        // Se la casella è vuota (niente sconto) o non attiva, il sito non mostra nulla.
        return dayRepository.findByAnnoAndGiorno(anno, giorno)
                .filter(AdventService::isFilledAndActive)
                .map(AdventDayResponse::new);
    }

    /** Solo i giorni compilati (con sconto) e attivi vengono mostrati al cliente. */
    static boolean isFilledAndActive(AdventDay day) {
        if (day == null || !day.isAttivo()) return false;
        String sconto = day.getSconto();
        return sconto != null && !sconto.isBlank();
    }

    @Transactional
    public void ensureCurrentYear() {
        ensureDays(todayRome().getYear());
        requireSettings();
    }

    private void ensureDays(int anno) {
        if (dayRepository.countByAnno(anno) >= LAST_DAY) {
            return;
        }
        List<AdventDay> missing = new ArrayList<>();
        for (int g = FIRST_DAY; g <= LAST_DAY; g++) {
            if (dayRepository.findByAnnoAndGiorno(anno, g).isEmpty()) {
                AdventDay day = new AdventDay();
                day.setAnno(anno);
                day.setGiorno(g);
                day.setTitolo("Giorno " + g);
                day.setAttivo(false);
                missing.add(day);
            }
        }
        if (!missing.isEmpty()) {
            dayRepository.saveAll(missing);
        }
    }

    private AdventSettings requireSettings() {
        return settingsRepository.findById(1L).orElseGet(() -> {
            AdventSettings created = new AdventSettings();
            created.setId(1L);
            created.setAbilitato(true);
            return settingsRepository.save(created);
        });
    }

    private int resolveAnno(Integer annoOverride) {
        if (annoOverride != null && annoOverride >= 2024 && annoOverride <= 2100) {
            return annoOverride;
        }
        return todayRome().getYear();
    }

    private static void validateGiorno(int giorno) {
        if (giorno < FIRST_DAY || giorno > LAST_DAY) {
            throw new BadRequestException("Il giorno Avvento deve essere tra " + FIRST_DAY + " e " + LAST_DAY);
        }
    }

    private static String blankToNull(String value) {
        if (value == null) return null;
        String t = value.trim();
        return t.isEmpty() ? null : t;
    }
}
