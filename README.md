# Gioco sparatoria
**Gioco sparatoria è un gioco multiplayer 2 vs 2 in cui l'obiettivo è eliminare la squadra avversaria. Ogni giocatore ha 3 cuori; ogni colpo subito fa perdere mezzo cuore. Nella mappa ci sono cespugli dove i giocatori possono nascondersi. Oltre a poter giocare le partite si possono guardare le partite**
---
## Caratteristiche principali

- Partite 2 vs 2 (due squadre da 2 giocatori).
- Ogni giocatore ha 3 cuori.
- Un colpo riduce la vita di mezzo cuore.
- Cespugli nella mappa che offrono nascondiglio ai giocatori.
- Guardare le partite.
## Installazione
**Esegui il seguente comando per installare i pacchetti:**

```bash
npm install
```
 **Modificare il file .env specificando il valore corretto per ciascuna variabile d'ambiente (N.B.: molto probabilmente dovrà cambiare il numero di porta del processo che io ho messo la 3307 ma che di solito la porta usata (di default) dal processo MySQL è la 3306 ).**  
## Esecuzione 
**Esegui il seguente comando per far partire il server:**
```bash
node index.js
```
**Collegarsi su http://localhost:8000/**
---
## Tecnologie (client)

- Phaser (fisica Arcade):permette di gestire la fisica dei miei oggetti, il movimento dei personaggi, dei proiettili e delle collisioni tra proiettili e avversari e la gestione della camera che insegue il player controllato dall'utente. 

---
## Comandi di gioco (se la dimensione in termini di larghezza della finestra è inferiore ai 800px compaiono direttamente i pulsanti per muovere il player o l'arma e per sparare):

- Tasto "s" per sparare
- Tasto "r" + frecce direzionali per muovere l'arma in alto o basso , sinistra o destra (questo in base alla direzione del player)
- Frecce direzionali per muovere il player in alto, basso, sinistra e destra
- Per chi guarda la partita ha alla sinistra e destra della finestra due appositi pulsanti per poter cambiare il player da guardare (nel caso in cui il player che si sta guardando venga eliminato, la camera "punterà" automaticamente al prossimo player rimasto in vita)

---
## Dipendenze (server) (Node.js)

- Pacchetto http
- Pacchetto express
- Pacchetto socket.io
- Pacchetto mysql2/promise per poter fare query al mio database MySQL in modo asincrono