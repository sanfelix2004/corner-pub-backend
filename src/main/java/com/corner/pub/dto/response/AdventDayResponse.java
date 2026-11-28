package com.corner.pub.dto.response;

import com.corner.pub.model.AdventDay;
import com.corner.pub.model.AdventSettings;

import java.time.LocalDate;
import java.time.ZoneId;

public class AdventDayResponse {

    private static final ZoneId ROME = ZoneId.of("Europe/Rome");

    private Long id;
    private int anno;
    private int giorno;
    /** Data mostrata sul sito (ISO yyyy-MM-dd). */
    private LocalDate data;
    private String titolo;
    private String descrizione;
    /** Premio/offerta a testo libero (campo storico "sconto"). */
    private String sconto;
    private boolean attivo;
    /** true = card di test indipendente dal giorno di calendario. */
    private boolean test;

    public AdventDayResponse() {
    }

    public AdventDayResponse(AdventDay day) {
        this.id = day.getId();
        this.anno = day.getAnno();
        this.giorno = day.getGiorno();
        this.data = LocalDate.of(day.getAnno(), 12, day.getGiorno());
        this.titolo = day.getTitolo();
        this.descrizione = day.getDescrizione();
        this.sconto = day.getSconto();
        this.attivo = day.isAttivo();
        this.test = false;
    }

    public static AdventDayResponse fromTest(AdventSettings settings, int anno) {
        LocalDate today = LocalDate.now(ROME);
        AdventDayResponse r = new AdventDayResponse();
        r.id = null;
        r.anno = anno;
        r.giorno = 0;
        r.data = today;
        r.titolo = settings.getTestTitolo();
        r.descrizione = settings.getTestDescrizione();
        r.sconto = settings.getTestPremio();
        r.attivo = true;
        r.test = true;
        return r;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public int getAnno() {
        return anno;
    }

    public void setAnno(int anno) {
        this.anno = anno;
    }

    public int getGiorno() {
        return giorno;
    }

    public void setGiorno(int giorno) {
        this.giorno = giorno;
    }

    public LocalDate getData() {
        return data;
    }

    public void setData(LocalDate data) {
        this.data = data;
    }

    public String getTitolo() {
        return titolo;
    }

    public void setTitolo(String titolo) {
        this.titolo = titolo;
    }

    public String getDescrizione() {
        return descrizione;
    }

    public void setDescrizione(String descrizione) {
        this.descrizione = descrizione;
    }

    public String getSconto() {
        return sconto;
    }

    public void setSconto(String sconto) {
        this.sconto = sconto;
    }

    public boolean isAttivo() {
        return attivo;
    }

    public void setAttivo(boolean attivo) {
        this.attivo = attivo;
    }

    public boolean isTest() {
        return test;
    }

    public void setTest(boolean test) {
        this.test = test;
    }
}
