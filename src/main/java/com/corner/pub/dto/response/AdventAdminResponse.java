package com.corner.pub.dto.response;

import java.util.List;

public class AdventAdminResponse {

    private boolean abilitato;
    private Integer forzaGiorno;
    private int anno;
    private List<AdventDayResponse> giorni;

    public AdventAdminResponse() {
    }

    public AdventAdminResponse(boolean abilitato, Integer forzaGiorno, int anno, List<AdventDayResponse> giorni) {
        this.abilitato = abilitato;
        this.forzaGiorno = forzaGiorno;
        this.anno = anno;
        this.giorni = giorni;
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
