# Deploy automatico

Ogni modifica che arriva su `main` va online da sola. Il VPS controlla GitHub ogni minuto e, se `main` è cambiato, scarica il codice, costruisce l'app e la riavvia. Non servono password su GitHub né un computer acceso.

- **La build fallisce:** il sito in funzione non viene toccato.
- **L'app nuova non risponde:** torna online la versione precedente. Una modifica al database già applicata non viene annullata.
- **Tentativi:** se falliscono la rete o la build, lo stesso commit viene provato al massimo 3 volte. Se l'app non risponde, una volta sola. Poi si aspetta il commit successivo.
- Durante il riavvio il sito resta irraggiungibile per poco.

## Installare o aggiornare

Da un computer con `scripts/.aruba.env`:

```bash
bash scripts/deploy-aruba.sh --install-auto
```

Va ripetuto quando cambiano i file di questa cartella: le copie usate dal VPS stanno in `/usr/local/lib/corner-autodeploy` e non si aggiornano con il deploy.

## Comandi sul VPS

```bash
journalctl -u corner-autodeploy -n 100          # registro
cat /var/lib/corner-autodeploy/deployed-sha     # commit online
rm -f /var/lib/corner-autodeploy/attempts       # riprova un commit fallito
systemctl disable --now corner-autodeploy.timer # sospendi
systemctl enable --now corner-autodeploy.timer  # riattiva
```

Le modifiche al `Caddyfile` arrivano sul VPS ma il proxy non viene riavviato: per applicarle serve un `docker restart corner_caddy_1`.
