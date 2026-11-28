package com.corner.pub.model;

import jakarta.persistence.*;

@Entity
@Table(name = "advent_settings")
public class AdventSettings {

    @Id
    private Long id = 1L;

    /** Se false, il popup Avvento non appare sul sito. */
    @Column(nullable = false)
    private boolean abilitato = true;

    /**
     * Solo per anteprima: se valorizzato (1–23), l'API pubblica
     * restituisce quel giorno anche fuori dal periodo 1–23 dicembre.
     */
    @Column(name = "forza_giorno")
    private Integer forzaGiorno;

    /**
     * Test indipendente dal calendario: se attivo (e con premio compilato)
     * la card esce sul sito anche fuori dal 1–23 dicembre.
     */
    @Column(name = "test_attivo", nullable = false)
    private boolean testAttivo = false;

    @Column(name = "test_titolo", length = 120)
    private String testTitolo;

    /** Testo libero del premio (es. "Alette a 2€", "Bibita gratis", "Nuggets -20%"). */
    @Column(name = "test_premio", length = 180)
    private String testPremio;

    @Column(name = "test_descrizione", length = 1000)
    private String testDescrizione;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public boolean isAbilitato() {
        return abilitato;
    }

    public void setAbilitato(boolean abilitato) {
        this.abilitato = abilitato;
    }

    public Integer getForzaGiorno() {
        return forzaGiorno;
    }

    public void setForzaGiorno(Integer forzaGiorno) {
        this.forzaGiorno = forzaGiorno;
    }

    public boolean isTestAttivo() {
        return testAttivo;
    }

    public void setTestAttivo(boolean testAttivo) {
        this.testAttivo = testAttivo;
    }

    public String getTestTitolo() {
        return testTitolo;
    }

    public void setTestTitolo(String testTitolo) {
        this.testTitolo = testTitolo;
    }

    public String getTestPremio() {
        return testPremio;
    }

    public void setTestPremio(String testPremio) {
        this.testPremio = testPremio;
    }

    public String getTestDescrizione() {
        return testDescrizione;
    }

    public void setTestDescrizione(String testDescrizione) {
        this.testDescrizione = testDescrizione;
    }
}
