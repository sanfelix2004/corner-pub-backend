package com.corner.pub.model;

import jakarta.persistence.*;

@Entity
@Table(
        name = "advent_day",
        uniqueConstraints = @UniqueConstraint(name = "uk_advent_anno_giorno", columnNames = {"anno", "giorno"})
)
public class AdventDay {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private int anno;

    /** Giorno del calendario (1–23 dicembre). */
    @Column(nullable = false)
    private int giorno;

    @Column(length = 120)
    private String titolo;

    @Column(length = 1000)
    private String descrizione;

    /** Premio/offerta a testo libero (es. "Alette a 2€", "Bibita gratis", "Nuggets -20%"). */
    @Column(length = 180)
    private String sconto;

    @Column(nullable = false)
    private boolean attivo = false;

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
}
