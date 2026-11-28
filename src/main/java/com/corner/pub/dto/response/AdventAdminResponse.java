package com.corner.pub.dto.response;

import java.util.List;

public class AdventAdminResponse {

    private boolean abilitato;
    private Integer forzaGiorno;
    private boolean testAttivo;
    private String testTitolo;
    private String testPremio;
    private String testDescrizione;
    private int anno;
    private List<AdventDayResponse> giorni;

    public AdventAdminResponse() {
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

    public int getAnno() {
        return anno;
    }

    public void setAnno(int anno) {
        this.anno = anno;
    }

    public List<AdventDayResponse> getGiorni() {
        return giorni;
    }

    public void setGiorni(List<AdventDayResponse> giorni) {
        this.giorni = giorni;
    }
}
