const {createServer} = require("http");
const express = require("express");
const {Server} = require("socket.io");
const db = require("./database");

const app = express();
const server = createServer(app)
const io = new Server(server);

let accounts = [];
let games = [];

let accountGame = new Map();
let gamesTeam = new Map();
let socketMap = new Map();
let spectators = new Map();

app.use(express.static("public"));
app.use(express.json());

// Gestisce le operazioni di login e register

app.post("/auth", async (req, res) => {

    let object = req.body;
    let account = null;
    let msg = "";
    
    if(object.operationAuth == "login"){
        account = accounts.find(acc => acc.username == object.username && acc.password == object.password);
        msg = "Username e/o password sbagliate";
    }
    else if(object.operationAuth == "register"){
        let existsAccount = accounts.find(acc => acc.username == object.username || acc.password == object.password);
        if(existsAccount == null && object.username != "" && object.password != ""){
            account = await db.createAccount(object.username, object.password);
            accounts.push(account);
        }
        msg = "Username e/o password già usate cambiarle oppure non hai inserito nessun username e/o password";
    }
    
    if(account == null) return res.status(200).json({res: msg, statusCode: 0});
    const response = {
        account: account,
        games: games
    }
    return res.status(200).json(response);
});

// Gestisce le operazioni che vengono fatti sui game che vanno dall'annullare la partita o a partecipare in una partita

app.post('/action/game/:idGame', (req, res) => {
    
    const account = req.body.account;
    const idGame = req.params.idGame;
    const existsAccountGame = accountGame.get(account.id);
    const indexGame = games.findIndex(game => game.id == idGame);
    const socketAccount = socketMap.get(Number(account.id));

    if(indexGame == -1 || socketAccount == null) return res.status(200).json({ res: "Il match a cui vuoi partecipare non esiste", statusCode: 0});
    
    const existsGame = games[indexGame];
    
    if(existsAccountGame != null && existsAccountGame == idGame){
        // Se l'azione viene partita dall'utente che ha creato la partita e per annullarla
        if(existsGame.id_account == account.id){
            for (let [chiave, valore] of accountGame.entries()) {
                if (valore == idGame){
                    let socket = socketMap.get(chiave);
                    if(socket != null) socket.leave(existsGame.name_game);
                    accountGame.delete(chiave);
                }
            }
    
            db.deleteGame(idGame);
            gamesTeam.delete(idGame);
            games.splice(indexGame, 1);
            io.sockets.emit("deleteGame", existsGame);
    
        }
        else{
            // Un utente che non ha creato la partita, vuole annullare la sua partecipazione
            existsGame.numParticipants--;
            accountGame.delete(account.id);
            const gameTeam = gamesTeam.get(existsGame.id);
            const index0 = gameTeam.teams[0].findIndex(acc => acc.id == account.id);
    
            if(index0 != -1){
                gameTeam.teams[0].splice(index0, 1);
                if(gameTeam.teams[1].length == 1) gameTeam.nextTeam = (gameTeam.nextTeam + 1 ) % 2;
            }

            const index1 = gameTeam.teams[1].findIndex(acc => acc.id == account.id);
            if(index1 != -1){
                gameTeam.teams[1].splice(index1, 1);
                if(gameTeam.teams[0].length == 1) gameTeam.nextTeam = (gameTeam.nextTeam + 1 ) % 2;

            }
            socketAccount.leave(existsGame.name_game);
            io.sockets.emit("updateNumParticipants", existsGame, account.id, false);
        
        }
    }
    else if(existsAccountGame != idGame && accountGame.get(account.id) == null && existsGame.numParticipants < 4){
        // Se l'utente vuole partecipare alla partita e l'utente non deve essere in attesa di una partita e ovviamente il numero di partecipanti non deve essere uguale a 4  
        existsGame.numParticipants++;
        accountGame.set(account.id, idGame);
        socketAccount.join(existsGame.name_game);
        
        const player = {
            id: account.id,
            username: account.username
        }

        const gameTeam = gamesTeam.get(existsGame.id);
        gameTeam.teams[gameTeam.nextTeam].push(player);
        if(gameTeam.teams[(gameTeam.nextTeam + 1 ) % 2].length < 2) gameTeam.nextTeam = (gameTeam.nextTeam + 1 ) % 2;
        io.sockets.emit("updateNumParticipants", existsGame, account.id, true);
    }
    else if(accountGame.get(account.id) != null) return res.status(200).json({res: "Errore stai tentando di entrare in una partita mentre sei in attesa", statusCode: 0});
    // Se si è raggiunto il numero di partecipanti inizia la partita
    if(existsGame.numParticipants == 4 && existsGame.state == -1){
    
        existsGame.state = 0;
        io.sockets.emit("gameUpdate", existsGame);
        const gameTeam = gamesTeam.get(existsGame.id);
        const posPlayer = [
            // left e top 
            [20, 50],
            [20, 400], 
            [1100, 20], 
            [1100, 400] 
        ]; 
        // Si manda la posizione dei player e inizializzare il numero di cuori
        const posBushes = generateBushes();
        gameTeam.posBushes = posBushes;
        io.to(existsGame.name_game).emit("initGame", gameTeam, posPlayer, posBushes, existsGame);
        for(let i = 0; i < gameTeam.teams.length; i++){
            for(let j = 0; j < gameTeam.teams[i].length; j++){
                gameTeam.teams[i][j].heart = 3;
                gameTeam.teams[i][j].pos = posPlayer[i * 2 + j];
                gameTeam.teams[i][j].speed = 100;
                gameTeam.teams[i][j].direction = "orizzontalRight";
                gameTeam.teams[i][j].numFrame = 0;
                gameTeam.teams[i][j].rotateWeapon = 0;
                gameTeam.teams[i][j].run = false;
                gameTeam.teams[i][j].nBullet = 0;
                gameTeam.teams[i][j].bullets = [];
                gameTeam.teams[i][j].directionX = 1;
                gameTeam.teams[i][j].directionY = 1;
            }
        }
        db.updateGameById(existsGame.id, existsGame.state, "", "", "");
    }
    
    return res.status(200).json({ res: "Operazione avvenuta con successo", statusCode: 1})

});

// Si gestisce la creazione di una partita

app.post("/newGame", async (req, res)=>{

    const object = req.body;
    const existsGame = games.find(game => game.name_game == object.nameGame);
    const socketAccount = socketMap.get(object.idAccount);
    const existsAccountGame = accountGame.get(object.idAccount);

    if(existsGame != null || socketAccount == null) return res.status(200).json({res: "Errore nella creazione della partita", statusCode: 0});
    // Si controlla se l'utente che sta creando la partita e già in attesa di un altra se e così si manda un errore
    if(existsAccountGame != null) return res.status(200).json({res: "Errore stai già partecipando a una partita", statusCode: 0});
    
    const game = await db.createGame(object.nameGame, object.idAccount);
    game.numParticipants = 1;
    games.push(game);
    accountGame.set(object.idAccount, game.id);    
    socketAccount.join(game.name_game);
    gamesTeam.set(game.id, {teams: [[], []], nextTeam: 0 });
    const gameTeam = gamesTeam.get(game.id);
    const existsAccount = accounts.find(acc => acc.id == object.idAccount);
    
    if(existsAccount == null) return res.status(400).send();
    
    const player = {
        id: existsAccount.id,
        username: existsAccount.username
    }

    gameTeam.teams[gameTeam.nextTeam].push(player);
    gameTeam.nextTeam = (gameTeam.nextTeam + 1 ) % 2;
    io.sockets.emit("newGame",game);
    return res.status(200).send();

});

// Si cerca in base all'id del player il suo team e se e 1 o 2 giocatore

function searchPlayer(idAccount, gameTeam){
    
    const index = {
        indexTeam: -1,
        indexRow: -1
    };

    for(let indexTeam = 0; indexTeam < gameTeam.teams.length; indexTeam++){
        for(let indexRow = 0; indexRow < gameTeam.teams[indexTeam].length; indexRow++){
            if(idAccount == gameTeam.teams[indexTeam][indexRow].id){
                index.indexTeam = indexTeam;
                index.indexRow = indexRow;
            }
        }
    }
    return index;

}

/*
Aggiorna la posizione del player 30 volte al secondo e poi ogni volta che la funzione viene inseguita incrementa il numero 
di frame +2 perché sul client il gioco gira a 60 fps e poi si manda a tutti i client connessi alla stanza (sia ai giocatori 
che spettatori) le posizioni aggiornate del player
*/
function posPlayer(idAccount, game, player){
    if(player.direction == ""){
        clearInterval(player.socketIntervall);
        player.socketIntervall = null;
        return null;
    }
    if(player.direction == "orizzontalLeft" && player.pos[0] > 0) player.pos[0] -= player.speed / 30;
    else if(player.direction == "orizzontalRight" && player.pos[0] < 1894) player.pos[0] += player.speed / 30;
    else if(player.direction == "verticalTop" && player.pos[1] > 0) player.pos[1] -= player.speed / 30;
    else if(player.direction == "verticalBottom" && player.pos[1] < 897) player.pos[1] += player.speed / 30;

    player.numFrame += 2;

    io.to(game.name_game).emit("updatePosPlayer", idAccount, player.pos, player.numFrame, player.direction);

}

// Restituisce tutti i dati riguardanti la partita escludendo gli intervalli

function getGameTeamInfo(gameTeam){
    return gameTeam.teams.map(team => 
        team.map(player => {
            const safeBullets = player.bullets.map(bullet => {
                const { socketIntervall, ...safeBullet } = bullet;
                return safeBullet;
            });

            const { socketIntervall, ...safePlayer } = player;
            return { ...safePlayer, bullets: safeBullets };
        })
    );
}

// Recupera i dati della partita e li manda al client

app.get("/recover/:gameId", (req, res) => {
    const gameId = req.params.gameId;
    const existsGame = games.find(game => game.id == gameId);
    if(existsGame == null || existsGame.state == 1) return res.status(200).json({ res: "Errore", statusCode: 0});
    const gameTeam = gamesTeam.get(existsGame.id);
    const safeTeams = getGameTeamInfo(gameTeam);

    return res.status(200).json({ gameTeam: {teams: safeTeams}, statusCode: 1 });
});

// I client che vogliano guardare la partita vengono registrati nella mappa spectators e mandati tutti i dati della partita

app.post("/spect/:idGame", (req, res) => {
    const gameId = req.params.idGame;
    const account = req.body.account; 
    const existsGame = games.find(game => game.id == gameId);
    const socketAccount = socketMap.get(account.id);

    if(existsGame == null || socketAccount == null) return res.status(200).json({ res: "Errore partita non trovata", statusCode: 0 });

    socketAccount.join(existsGame.name_game);
    spectators.set(account.id, gameId);

    const gameTeam = gamesTeam.get(existsGame.id);
    const safeTeams = getGameTeamInfo(gameTeam);

    return res.status(200).json({ gameTeam: {teams: safeTeams, posBushes: gameTeam.posBushes}, statusCode: 1 });
});


// Middleware che mi serve per controllare nelle successive richieste, se la partita esiste anche l'account e che la partita non sia terminata

app.use("/game/:gameId", (req, res, next) => {
    const gameId = req.params.gameId;
    const existsGame = games.find(game => game.id == gameId);
    const existsAccount = accounts.find(acc => acc.id == req.body.idAccount);

    if(existsGame == null || existsAccount == null || existsGame.state == 1 || spectators.get(existsAccount.id)){
        return res.status(200).json({ res: "Errore", statusCode: 0});
    }

    const gameTeam = gamesTeam.get(existsGame.id);
    for(let i = 0; i < gameTeam.teams.length; i++){
        for(let j = 0; j < gameTeam.teams[i].length; j++){
            if(gameTeam.teams[i][j].id == existsAccount.id && gameTeam.teams[i][j].heart <= 0){
                return res.status(200).json({ res: "Sei già stato eliminato", statusCode: 0});
            }
        }
    } 
    
    req.game = existsGame;
    req.account = existsAccount;
    next();

});

// Impostano la rotazione dell'arma

function descRotate(player){
    if(player.rotateWeapon > -20) player.rotateWeapon--;
}

function incRotate(player){
    if(player.rotateWeapon < 20) player.rotateWeapon++;
}

// In base alla direzioen del player si chiama la funzione per la rotazione dell'arma

function updatePositionWeapon(player, op){
    if((op == "rotateDown" && player.direction == "orizzontalLeft") || (op == "rotateUp" && player.direction == "orizzontalRight")
        || (op == "rotateLeft" && player.direction == "verticalTop") || (op == "rotateRight" && player.direction == "verticalBottom")){
        descRotate(player);
    }
    else if((op == "rotateDown" && player.direction == "orizzontalRight") || (op == "rotateUp" && player.direction == "orizzontalLeft")
        || (op == "rotateLeft" && player.direction == "verticalBottom") || (op == "rotateRight" && player.direction == "verticalTop")){ 
        incRotate(player);
    }
}

// Aggiorna la posizione del bullet 30 volte al secondo e si manda l'aggiornamento ai client connessi

function posBullet(bullet, game, player){
    bullet.x += bullet.velocityX / 30;
    bullet.y += bullet.velocityY / 30;
    if(bullet.x < 0 || bullet.x > 2000 || bullet.y < 0 || bullet.y > 1000){
        clearInterval(bullet.socketIntervall);
        bullet.socketIntervall = null;
        const bulletIndex = player.bullets.findIndex(bull => bull.id == bullet.id);

        if(bulletIndex != -1) player.bullets.splice(bulletIndex, 1);
        return;
    }
    bullet.numFrame += 2;

    io.to(game.name_game).emit("updatePosBullet", bullet.x, bullet.y, bullet.id, bullet.numFrame, bullet.velocityX, bullet.velocityY);
}

// Crea il nuovo bullet e imposta l'intervallo

app.post("/game/:gameId/generateBullet", (req, res) => {
    const game = req.game;
    const account = req.account;
    const x = req.body.x;
    const y = req.body.y;
    const gameTeam = gamesTeam.get(game.id);
    const index = searchPlayer(account.id, gameTeam);
    const player = gameTeam.teams[index.indexTeam][index.indexRow];
    player.nBullet++;
    const bullet = { x: x, y: y, id: player.id+";"+player.nBullet, numFrame: req.body.lastTimeUpdate, direction: player.direction};
    const angle = player.rotateWeapon * (Math.PI / 180);
    let velocityX = 0;
    let velocityY = 0;
    if(player.direction == "orizzontalLeft"){
        const directionY = player.rotateWeapon != 0 ? -1 : 1;
        velocityX = player.directionX * Math.cos(angle) * 300;
        velocityY = directionY * Math.sin(angle) * 300;
    }
    else if(player.direction == "orizzontalRight"){
        velocityX = Math.cos(angle) * 300;
        velocityY = Math.sin(angle) * 300;
    }
    else if(player.direction == "verticalTop"){
        velocityX = Math.sin(angle) * 300;
        velocityY = player.directionY * Math.cos(angle) * 300;
    }
    else if(player.direction == "verticalBottom"){
        const directionX = player.rotateWeapon > 0 ? -1: -1;
        velocityX = directionX * Math.sin(angle) * 300;
        velocityY = Math.cos(angle) * 300;
    }
    bullet.velocityX = velocityX;
    bullet.velocityY = velocityY;
    bullet.rotateWeapon = player.rotateWeapon;
    bullet.socketIntervall = setInterval( () => posBullet(bullet, game, player), 1000/30);
    player.bullets.push(bullet);
    return res.status(200).send();
});

// Elimina il bullet

app.post("/game/:gameId/deleteBullet", (req, res) => {
    const game = req.game;
    const account = req.account;
    const gameTeam = gamesTeam.get(game.id);
    const index = searchPlayer(account.id, gameTeam);
    const player = gameTeam.teams[index.indexTeam][index.indexRow];
    const bulletId = req.body.bulletId;
    const bulletIndex = player.bullets.findIndex(bullet => bullet.id == bulletId);

    if(bulletIndex != -1){
        const socketAccount = socketMap.get(Number(account.id));
        clearInterval(player.bullets[bulletIndex].socketIntervall);
        player.bullets[bulletIndex].socketIntervall = null;
        player.bullets.splice(bulletIndex, 1);
        socketAccount.to(game.name_game).emit("deleteBullet", bulletId);
    }

    return res.status(200).send();
});

// Imposta la direction in base alla direction

function setDirectionXY(player){
    if(player.direction == "orizzontalLeft") player.directionX = -1;
    else if(player.direction == "orizzontalRight") player.directionX = 1;
    else if(player.direction == "verticalTop") player.directionY = -1;
    else if(player.direction == "verticalBottom") player.directionY = 1;
}

// Gestisce tutte le richieste fatte alla pressione di un tasto e bottone per muovere il personaggio o l'arma

app.post("/game/:gameId/keyDown", (req, res) => {
    const game = req.game;
    const account = req.account;
    const opPos = req.body.opPos;
    const gameTeam = gamesTeam.get(game.id);
    const index = searchPlayer(account.id, gameTeam);

    let op = "";
    
    if(opPos["r"] && opPos["arrowup"]) op = "rotateUp";
    else if(opPos["r"] && opPos["arrowdown"]) op = "rotateDown";

    else if(opPos["r"] && opPos["arrowleft"]) op = "rotateLeft";
    else if(opPos["r"] && opPos["arrowright"]) op = "rotateRight";
    
    else if(opPos["arrowleft"]) op = "orizzontalLeft";
    else if(opPos["arrowright"]) op = "orizzontalRight";
    
    else if(opPos["arrowup"]) op = "verticalTop";
    else if(opPos["arrowdown"]) op = "verticalBottom";
    const player = gameTeam.teams[index.indexTeam][index.indexRow];
    if(opPos["s"]) io.to(game.name_game).emit("toShoot", account.id);
    if(op == "rotateUp" || op == "rotateDown" || op == "rotateLeft" || op == "rotateRight"){
        updatePositionWeapon(player, op);
        io.to(game.name_game).emit("updatePositionWeapon", account.id, player.rotateWeapon);
    }
    else if(op != ""){
        player.run = true;
        io.to(game.name_game).emit(op, account.id);
        player.direction = op;
        // Imposta il frame passato dal client
        player.numFrame = req.body.lastTimeUpdate;
        setDirectionXY(player);
        if(player.socketIntervall == null){
            player.socketIntervall = setInterval( () => posPlayer(account.id, game, player), 1000/30);
        }
    }
    
    return res.status(200).send();

});

// Rilascio del tasto eliminazione dell'intervallo e mandare la "notifica" del rilascio del tasto ai client connessi

app.post("/game/:gameId/keyUp", (req, res) => {
    
    const game = req.game;
    const account = req.account;
    const gameTeam = gamesTeam.get(game.id);
    const index = searchPlayer(account.id, gameTeam);
    const player = gameTeam.teams[index.indexTeam][index.indexRow];
    clearInterval(player.socketIntervall);
    player.socketIntervall = null;
    const time = req.body.lastTimeUpdate - player.numFrame;
    player.numFrame = req.body.lastTimeUpdate;
    if(player.direction == "orizzontalLeft") player.pos[0] -= player.speed / 60 * time;
    else if(player.direction == "orizzontalRight") player.pos[0] += player.speed / 60 * time;
    else if(player.direction == "verticalTop") player.pos[1] -= player.speed / 60 * time;
    else if(player.direction == "verticalBottom") player.pos[1] += player.speed / 60 * time;
    if(player.pos[0] < 0) player.pos[0] = 0;
    else if(player.pos[0] > 1894) player.pos[0] = 1894;
    if(player.pos[1] < 0) player.pos[1] = 0;
    else if(player.pos[1] > 897) player.pos[1] = 897;
    player.run = false;
    io.to(game.name_game).emit("keyUp", account.id, player.pos, player.numFrame);
    return res.status(200).send();

});

// Restituisce il numero di cuori di un preciso giocatore

app.post("/:gameId/heart", (req, res) => {
    const gameId = req.params.gameId;
    const index = req.body.index;
    const game = games.find(game => game.id == gameId);
    const gameTeam = gamesTeam.get(game.id);

    if(game == null || gameTeam == null) return res.status(200).json({ res: "Errore", statusCode: 0});
    return res.status(200).json({heart: gameTeam.teams[index.indexTeam][index.indexRow].heart});

});

// Gestisce la richiesta di un player colpito da un proiettile

app.post("/game/:idGame/hit", (req, res) => {

    const index = req.body.index; 
    const game = req.game;
    if(index.indexTeam < 0 || index.indexRow < 0) return res.status(200).json({ res: "errore", statusCode: 0});

    const gameTeam = gamesTeam.get(game.id);
    // Controllo se il player ha ancora vita da togliere 
    if(gameTeam.teams[index.indexTeam][index.indexRow].heart >= 0.5) gameTeam.teams[index.indexTeam][index.indexRow].heart -= 0.5;
    const account = req.account;
    const indexPlayerBullet = searchPlayer(account.id, gameTeam);
    const player = gameTeam.teams[indexPlayerBullet.indexTeam][indexPlayerBullet.indexRow];
    const bulletId = req.body.bulletId;
    const bulletIndex = player.bullets.findIndex(bullet => bullet.id == bulletId);
    if(bulletIndex != -1){
        const socketAccount = socketMap.get(Number(account.id));
        player.bullets.splice(bulletIndex, 1);
        socketAccount.to(game.name_game).emit("deleteBullet", game.id, account.id, bulletId);
    }
    let test = true;

    for(let i = 0; i < gameTeam.teams[index.indexTeam].length; i++){
        if(gameTeam.teams[index.indexTeam][i].heart > 0 ) test = false;
        if(gameTeam.teams[index.indexTeam][i].heart == 0){
            io.to(game.name_game).emit("hitPlayer", index.indexTeam, index.indexRow, 
                                gameTeam.teams[index.indexTeam][index.indexRow].heart, req.body.bulletId);
            gameTeam.teams[index.indexTeam][i].heart = -1;
            io.to(game.name_game).emit("deletePlayer", gameTeam.teams[index.indexTeam][i].id);
        }
    }
    // Se tutte e due i player di una squadra sono morti allora la partita finisce e si determina chi ha vinto e si aggiorna il record nel database
    if(test){
        game.state = 1;
        if(index.indexTeam == 0){

            const teamWin = gameTeam.teams[1][0].id+";"+gameTeam.teams[1][1].id;
            const teamLose = gameTeam.teams[0][0].id+";"+gameTeam.teams[0][1].id;

            db.updateGameById(game.id, 1, 2, teamWin, teamLose);
            game.result = 2; 
            game.team_win = teamWin;
            game.team_lose = teamLose;
            io.to(game.name_game).emit("endGame", 2, 1, games);
            
        }
        else{

            const teamLose = gameTeam.teams[1][0].id+";"+gameTeam.teams[1][1].id;
            const teamWin = gameTeam.teams[0][0].id+";"+gameTeam.teams[0][1].id;
            db.updateGameById(game.id, 1, 1, teamWin, teamLose);

            game.result = 1;
            game.team_win = teamWin;
            game.team_lose = teamLose;
            io.to(game.name_game).emit("endGame", 1 , 2, games);

        }

        io.sockets.emit("gameUpdate",game);

        // Una volta finita la partita tutti client e spettatori abbandonano la stanza a cui eranno connessi
        for(let [chiave, valore] of accountGame.entries()) {
            if(valore == game.id){
                let socket = socketMap.get(chiave);
                if(socket != null) socket.leave(game.name_game);
                accountGame.delete(chiave);
            }
        }
        for(let [chiave, valore] of spectators.entries()) {
            if(valore == game.id){
                let socket = socketMap.get(chiave);
                if(socket != null) socket.leave(game.name_game);
                spectators.delete(chiave);
            }
        }
        gamesTeam.delete(game.id);
    }
    else if(gameTeam.teams[index.indexTeam][index.indexRow].heart > 0){
        io.to(game.name_game).emit("hitPlayer", index.indexTeam, index.indexRow, 
                                gameTeam.teams[index.indexTeam][index.indexRow].heart, req.body.bulletId);
    }
    return res.status(200).json({res: "", statusCode: 1});
});

// Restituisce un numero pseudo causale compreso tra min e max
function getRandomInRange(min, max){
    return Math.floor(Math.random() * (max - min + 1)) + min;
}
//Controllo per vedere se un elemento si sovrappone a un altro
function isOverlaid(rect1, rect2){
    return !(rect1.right < rect2.left || rect1.left > rect2.right ||
             rect1.bottom < rect2.top || rect1.top > rect2.bottom);
}

// Creazione delle coordinate dei cespugli all'interno della mappa

function generateBushes(){

    const gameWidth = 2000;
    const gameHeight = 1000;
    const bushCount = getRandomInRange(2, 7);
    const safeMarginTop = 60;
    const safeMarginBottom = 180;
    const safeMarginLeft = 60;
    const safeMarginRight = 230;
    const bushes = [];

    for (let i = 0; i < bushCount; i++) {
        let attempts = 0;
        while (attempts < 10) {
            const maxX = gameWidth - safeMarginRight;
            const maxY = gameHeight - safeMarginBottom;
            const posX = getRandomInRange(safeMarginLeft, maxX);
            const posY = getRandomInRange(safeMarginTop, maxY);
            attempts++;
            const newRect = {
                left: posX,
                top: posY,
                right: posX + 200,
                bottom: posY + 150
            };
            if (!bushes.some(bush => isOverlaid(newRect, bush))) {
                bushes.push(newRect);
                break;
            }
        }
    }
    return bushes;
}

// Quando si crea una nuova connessione si inserisce nella map l'id dell'account mappondolo con la socket associata all'account

io.on("connection", socket => {
    socketMap.set(Number(socket.handshake.query.accountId), socket);
});

// Si recuperano i record dal server MySql

(async () => {

    await db.initDatabase(); 
    server.listen(8000, async () => {
        console.log("Server in ascolto sulla porta 8000");
        accounts = await db.readAccounts();
        games = await db.readGames();
    });

})();