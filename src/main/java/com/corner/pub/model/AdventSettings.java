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
}
