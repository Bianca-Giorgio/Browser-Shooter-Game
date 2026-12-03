let operation = document.querySelector(".form>#operation");
let titolo = document.querySelector(".form>.titolo");
let form = document.querySelector(".form>form")
let operationAuth = document.querySelector("form>#operationAuth");
let username = document.querySelector("form>.username");
let password = document.querySelector("form>.password");
let buttonSubmit = document.querySelector("form>.submit");
let precActiveCategory = -1;
/* 
Assoccio la callback da chiamare nel caso in cui l'utente clicca sull'elemento dando l'impressione di aver cliccato su 
un link e di essere riportati su un altra pagina 
*/

operation.addEventListener("click",register);

function login(){
    titolo.textContent = "Accedi all'account";
    operationAuth.value = "login";
    buttonSubmit.textContent = "Login";
    operation.textContent = "Non hai un account? Registrati";
    changeCallback(operation,"click",login,register);
}

function register(){
    titolo.textContent = "Crea un nuovo account";
    operationAuth.value = "register";
    buttonSubmit.textContent = "Register";
    operation.textContent = "Hai un account? Accedi";
    changeCallback(operation,"click",register,login);
}

function changeCallback(elemento,evento,oldCallback,newCallback){
    elemento.removeEventListener(evento,oldCallback);
    elemento.addEventListener(evento,newCallback);
}
// Assegna la callback da chiamare quando si deve inviare il form
form.addEventListener("submit", event => authentication(event));

async function authentication(event){
    // Non invio il form
    event.preventDefault();

    const payload = {
        operationAuth: operationAuth.value,
        username: username.value,
        password: password.value
    };

    const res = await sendRequest("/auth","POST",payload);
    // Se c'è qualche problema faccio vedere l'errore all'utente
    if(typeof(res) == "number" && res == -1) showError("Errore",event.target.parentElement);
    else if(res.statusCode == 0) showError(res.res, event.target.parentElement);
    if((typeof(res) == "number" && res == -1) || res.statusCode == 0) return;
    const myAccount = res.account;
    // Quando si crea la connessione con il server passo anche l'id dell'account
    const socket = io({
        query:{
            accountId: myAccount.id
        }
    });
    // Rimuovo gli elementi
    event.target.parentElement.remove();
    
    const games = res.games;
    createHomePage(games, myAccount, socket);
}

// Recupero i dati della partita da guardare e creo due bottoni per permettere all'utente di cambiare il player da guardare

async function spectGame(game, myAccount, socket){
    const gameTeam = (await sendRequest(`spect/${game.id}`,"POST", {account: myAccount})).gameTeam;
    document.body.innerHTML = "";
    const phaser = new Phaser.Game(getConfigGame());
    const posPlayer = [
        [gameTeam.teams[0][0].pos[0], gameTeam.teams[0][0].pos[1]],
        [gameTeam.teams[0][1].pos[0], gameTeam.teams[0][1].pos[1]],
        [gameTeam.teams[1][0].pos[0], gameTeam.teams[1][0].pos[1]],
        [gameTeam.teams[1][1].pos[0], gameTeam.teams[1][1].pos[1]]
    ];
    const div = document.createElement("div");
    const leftButton = window.innerWidth - 40;
    div.innerHTML = `<div><i class="bi bi-arrow-left-square prec_player" style=" left: 10px; position: absolute; font-size: 30px; z-index: 1000;" ></i>
            <i class="bi bi-arrow-right-square succ_player" style=" left: ${leftButton}px; position: absolute; font-size: 30px; z-index: 1000;"></i><div>`;
    document.body.appendChild(div.children[0]);
    setOffSocketEvent(socket);
    phaser.scene.start("Game", { myAccount, game, gameTeam, posPlayer, socket, posBushes: gameTeam.posBushes, spect: true });
}

// Restituisce la configurazione per il motore di gioco phaser

function getConfigGame(){
    return {
        type: Phaser.AUTO,
        width: window.innerWidth,
        height: window.innerHeight,
        backgroundColor: "#00ff00",
        physics: {
            default: "arcade",
            arcade: {
                gravity: { y: 0 },
                fps: 60,
                fixedStep: true
            }
        },
        audio: {
            noAudio: true  
        },
        scene: Game
    };
}

// Si recupera il contenuto dell'input che se e diverso da stringa vuota si chiama il metodo sendRequest che invia una richiesta al server

async function newGame(inputNewGame, myAccount){
    
    const nameGame = inputNewGame.value;
    if(nameGame != ""){
        
        const result = await sendRequest("/newGame","POST",{ nameGame: nameGame, idAccount:  myAccount.id });  
        inputNewGame.value = "";
        const containerGames = document.querySelector(".container_games");
        
        if(typeof(result) == "number" && result == -1) showError("Errore", containerGames);
        else if(result.statusCode == 0) showError(result.res, containerGames);
        
        setPositionError(containerGames);
    
    }
}

// Dai parametri presi farà una specifica richiesta al server 

async function sendRequest(url, meth, payload){
    
    const options = {
        method: meth,
        headers: {
            "Content-Type": "application/json"
        }
    };

    if(payload != "") options.body = JSON.stringify(payload);
    const data = await fetch(url, options);
    const contentType = data.headers.get("content-type");
    
    if(!data.ok) return -1;
    if(contentType == null || !contentType.includes("application/json")) return 1;
    
    const res = await data.json();
    return res;

}

// Ci sono i 2 campi della tabella (action e result) e in base alla categoria selezionata, nascondiamo un campo o l'altro

function setVisibilityHeader(activeCategory){

    const gridTable = document.querySelector(".grid_table");
    const headerAction = gridTable.querySelector(".header_action");
    const headerResult = gridTable.querySelector(".header_result");

    if(activeCategory == -1 || activeCategory == 0){
        headerAction.classList.remove("hidden");
        headerResult.classList.add("hidden");
    }
    else{
        headerResult.classList.remove("hidden");
        headerAction.classList.add("hidden");
    }

    precActiveCategory = activeCategory;
}

// Restituisce una stringa che rappresenta il record e se deve essere visualizzato o meno

function getVisibilityRecord(game, myAccount){
    
    const inputGame = document.querySelector(".game");
    const activeCategory = document.querySelector(".categories_game > .active");
    if(inputGame != null) inputGame.value = "";
    let valueActiveCategory = precActiveCategory;
    if(activeCategory != null) valueActiveCategory = activeCategory.getAttribute("value");
    let visibile = "";
    if(game.state != valueActiveCategory) visibile = "hidden";
    let template =`<div class="record ${visibile}" id="${game.id}" value="${game.state}" >
                    <div class="cell column_name_game">${game.name_game}</div> `;
    if(precActiveCategory != valueActiveCategory) setVisibilityHeader(valueActiveCategory);
    if(game.state == -1 || game.state == 0) template += `<div class="cell">${getAction(game, myAccount)}</div>`;
    else template += `<div class="cell">${getResult(game, myAccount)}</div>`;
    template += `</div>`;
    return template;
}

// Restituisce l'azione che l'utente può fare in base ai partecipanti e allo stato della partita

function getAction(game, myAccount){

    if(game.numParticipants == undefined) return "";
    if(game.state == 0) return `<i class="bi bi-eye watch_match" title="Guarda la partita"></i>`;

    let action = `<div class="numP">${game.numParticipants}</div> su 4`;
    if(game.numParticipants < 4 && game.id_account == myAccount.id){
        action = `<div class="numP">${game.numParticipants}</div> su 4 <button class="action cancel">Annulla</button>`;
    }
    else if(game.numParticipants < 4) {
        action = `<div class="numP">${game.numParticipants}</div> su 4 <button class="action enter">Entra</button>`;
    }
    return action;

}

// Restituisce il risultato della partita

function getResult(game, myAccount){
    let action = "";
    if(game.result == 0)  action = "La partita non è finita";
    else if(game.result == 1) action = "Ha vinto il team 1";
    else if(game.result == 2) action = "Ha vinto il team 2";
    if(game.state == 1 && game.team_win != null && game.team_win.split(";").length == 2 && (game.team_win.split(";")[0] == myAccount.id || game.team_win.split(";")[1] == myAccount.id)) action = "Hai vinto";
    if(game.state == 1 && game.team_lose != null && game.team_lose.split(";").length == 2 && (game.team_lose.split(";")[0] == myAccount.id || game.team_lose.split(";")[1] == myAccount.id)) action = "Hai perso";    
    return action;
}

// Cerca la partita in base al nome della partita e anche in base allo categoria selezionato il record sara visbile o meno 

function searchGame(inputGame, gridTable){

    const records = gridTable.querySelectorAll(".record");
    const nameGame = inputGame.value;
    for(let i = 0; i < records.length; i++){
        const columnNameGame = records[i].querySelector(".column_name_game");
        if(precActiveCategory == records[i].getAttribute("value") && columnNameGame.textContent.includes(nameGame)) records[i].classList.remove("hidden");
        else records[i].classList.add("hidden");
    }
}

// Manda la richiesta dell'azione dell'utente su una partita

async function executeAction(event, account){
    const id = event.target.parentElement.parentElement.id;
    const res = await sendRequest(`/action/game/${id}`, "POST", { account: account} );
    const containerGames = document.querySelector(".container_games");
    
    if(typeof(res) == "number" && res == -1) showError("Errore", containerGames);
    else if(res.statusCode == 0) showError(res.res, containerGames);
    
    setPositionError(containerGames);
}

// Inizializza il game

function initGame(myAccount, socket, gameTeam, posPlayer, posBushes, game){
    this.myAccount = myAccount;    
    this.game = game;
    document.body.innerHTML = "";
    createButtonGame();
    setOffSocketEvent(socket);
    const phaser = new Phaser.Game(getConfigGame());
    phaser.scene.start("Game", { myAccount, game, gameTeam, posPlayer, socket, posBushes, spect: false });
}

// Cerca l'indice che corrisponde all'id dell'utente nell'oggetto gameTeam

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

// Crea i bottoni per poter far camminare il player, muovere l'arma e sparare se la larghezza della finestra e minore a 800px

function createButtonGame(){
    if(window.innerWidth < 800){
        const tmp = document.createElement("div");
        const topCommand = window.innerHeight - 120; 
        const leftCommandPlayer = window.innerWidth - 150;
        const leftCommandWeapon = 50;
        const topShootButton = 70;
        const leftShootButton = 50;
        //  Creazione dei tasti che saranno visibile se la dimensione del dispositivo e inferiore ai 800 px 

        tmp.innerHTML = `<div class="command_player" style="top: ${topCommand}px; left: ${leftCommandPlayer}px;">
            <i class="bi bi-arrow-up-square command_top"></i>
            <i class="bi bi-arrow-down-square command_bottom"></i>
            <i class="bi bi-arrow-left-square command_left"></i>
            <i class="bi bi-arrow-right-square command_right"></i>
        </div>`;
        
        document.body.appendChild(tmp.children[0]);
        tmp.innerHTML = `<button class="square" style="top: ${topShootButton}px; left: ${leftShootButton}px;">
        <i class="bi bi-bullseye shoot_button"></i></button>`;
        
        document.body.appendChild(tmp.children[0]);
        tmp.innerHTML = `<div class="command_weapon" style="top: ${topCommand}px; left: ${leftCommandWeapon}px;">
            <i class="bi bi-arrow-up-square command_top"></i>
            <i class="bi bi-arrow-down-square command_bottom"></i>
            <i class="bi bi-arrow-left-square command_left"></i>
            <i class="bi bi-arrow-right-square command_right"></i>
        </div>`;
        
        document.body.appendChild(tmp.children[0]);
    }
}

// Prende un array di callback da eliminare insieme ai corrispettivi elementi html

function deleteButtonGame(buttonListeners){
    for(let i = 0; i < buttonListeners.length; i++){
        const button = buttonListeners[i];
        if(button == null) continue;

        button.element.removeEventListener("mousedown", button.activate);
        button.element.removeEventListener("touchstart", button.activate);
        button.element.removeEventListener("mouseup", button.deactivate);
        button.element.removeEventListener("touchend", button.deactivate);
    }
    buttonListeners.splice(0, buttonListeners.length);
    const button = document.querySelector(".command_player");
    if(button != null){
        button.remove();
        document.querySelector("button.square").remove();
        document.querySelector(".command_weapon").remove();
    }
}

// Creo la pagina cercare, giocare, guardare e creare una partita
function createHomePage(games, myAccount, socket){

    document.body.style.backgroundColor="#ddd";
    let template = "";

    for(let i = 0; i < games.length; i++) template += getVisibilityRecord(games[i], myAccount);
    const tmp = document.createElement("div");

    tmp.innerHTML =  `<div class="container"><div class="container_search">
        <input type="text" name="nameGame" class="game" placeholder="Cerca per nome partita">
        </div>
        <div class="container_games">
            <div class="categories_game">
                <div class="game_wait ${precActiveCategory == -1 ? "active": ""}" value="-1">
                    <p>In attesa</p>
                    <div class="circle green"></div>
                </div>
                <div class="game_start ${precActiveCategory == 0 ? "active": ""}" value="0">
                    <p>Iniziate</p>
                    <div class="circle yellow"></div>
                </div>
                <div class="game_finish ${precActiveCategory == 1 ? "active": ""}" value="1">
                    <p>Terminate</p>
                    <div class="circle red"></div>
                </div>
            </div>
            <div class="grid_table">
                <div class="header">Name game</div>
                <div class="header header_result hidden">Result</div>
                <div class="header header_action"></div>
                ${template}
            </div>
        </div>
        <div class="create_game">
            <input type="text" name="nameGame" class="name_game" placeholder="Nome partita">
            <button class="new_game">Crea partita</button>
        </div></div>`;

    document.body.appendChild(tmp.children[0]);
    initElements(games, myAccount, socket);
    setOnPageEventSocket(myAccount, socket);
}

// Inizializza gli elementi

function initElements(games, myAccount, socket){

    const buttonNewGame = document.querySelector(".new_game");
    const inputNewGame = document.querySelector(".name_game");
    const gridTable = document.querySelector(".grid_table");
    const inputGame = document.querySelector(".game");
    const buttonsGame = document.querySelectorAll(".action");
    const watchMatches = document.querySelectorAll(".watch_match");
    const buttonsCategory = document.querySelectorAll(".categories_game > div");

    for(let i = 0; i < buttonsCategory.length; i++){

        buttonsCategory[i].addEventListener("click", () => {
            const inputGame = document.querySelector(".game");
            if(inputGame != null) inputGame.value = "";
            const valueActiveCategory = buttonsCategory[i].getAttribute("value");
            inputGame.textContent = "";

            if(valueActiveCategory != precActiveCategory){

                setVisibilityHeader(valueActiveCategory);
                const records = gridTable.querySelectorAll(".record");
                const activeCategory = document.querySelector(".categories_game > .active");

                if(activeCategory != null) activeCategory.classList.remove("active");
                buttonsCategory[i].classList.add("active");
                
                for(let i = 0; i < records.length; i++){
                    const state = records[i].getAttribute("value");
                    if(state == valueActiveCategory) records[i].classList.remove("hidden");
                    else records[i].classList.add("hidden");
                }

            }

        });

    }

    buttonNewGame.addEventListener("click", () => newGame(inputNewGame, myAccount));
    inputGame.addEventListener("input", () => searchGame(inputGame, gridTable));

    for(let i = 0; i < buttonsGame.length; i++){
        buttonsGame[i].addEventListener("click", event => executeAction(event, myAccount));          
    }
    for(let i = 0; i < watchMatches.length; i++){
        const game = games.find(game => game.id == watchMatches[i].parentElement.parentElement.getAttribute("id"));
        watchMatches[i].addEventListener("click", () => spectGame(game, myAccount, socket) );
    }
}

// Imposta tutti gli eventi della creazione, eliminazione aggiornamento della partita e inizializzazione della partita

function setOnPageEventSocket(myAccount, socket){
    // Viene eseguita questa callback quando un utente prova a creare un nuovo game (con la creazione che va a buon fine)
    socket.on("newGame", game => {

        const tmp = document.createElement("div");
        tmp.innerHTML = getVisibilityRecord(game, myAccount);
        const gridTable = document.querySelector(".grid_table");
        gridTable.appendChild(tmp.children[0]);

        if(getAction(game, myAccount) != ""){ 
            const buttonGame = document.querySelectorAll(".action");
            const lastButtonGame = buttonGame[buttonGame.length-1];
            lastButtonGame.addEventListener("click", event => executeAction(event, myAccount));
        }
    });
    // Viene eseguita questa callback quando chi ha creato la partita l'annulla
    socket.on("deleteGame", deleteGame => {

        const recordDelete = document.getElementById(`${deleteGame.id}`);
        recordDelete.remove();
    
    });
    // Viene eseguita questa callback quando un utente si unisce o esce dalla lista di attesa dal game
    socket.on("updateNumParticipants", (updateGame, idAccount, register) => {
        
        const recordUpdate = document.getElementById(`${updateGame.id}`);
        const numPUpdate = recordUpdate.querySelector(".numP");

        numPUpdate.textContent = updateGame.numParticipants;
        
        if(idAccount == myAccount.id && register){
            const buttonAction = recordUpdate.querySelector(".action");
            buttonAction.classList.remove("enter");
            buttonAction.classList.add("cancel");
            buttonAction.textContent = "Annulla";
        }
        else if(idAccount == myAccount.id){
            const buttonAction = recordUpdate.querySelector(".action");
            buttonAction.classList.add("enter");
            buttonAction.classList.remove("cancel");
            buttonAction.textContent = "Entra";
        }

    });
    // Viene eseguita questa callback quando si raggiunge il numero di giocatori per avviare la partita
    socket.on("initGame", (gameTeam, posPlayer, posBushes, game) => initGame(myAccount, socket, gameTeam, posPlayer, posBushes, game));
    // Viene eseguita questa callback per aggiornare le informazioni riguardante il game
    socket.on("gameUpdate", game => {
        let gameUpdate = document.getElementById(`${game.id}`);
        if(gameUpdate == null) return;
        let fields = gameUpdate.querySelectorAll(".cell");
        if(fields == null) return;
        gameUpdate.setAttribute("value", game.state);
        if(game.state == 0){
            fields[1].innerHTML = getAction(game, myAccount);
            const watchMatch = fields[1].querySelector(".watch_match");
            watchMatch.addEventListener("click", () => spectGame(game, myAccount, socket) );
        }
        else if(game.state == 1) fields[1].textContent = getResult(game, myAccount);
        if(precActiveCategory != game.state) gameUpdate.classList.add("hidden");
        else gameUpdate.classList.remove("hidden");
    });
}

// Si eliminano gli eventi legati alla socket

function setOffSocketEvent(socket){
    socket.off("newGame");
    socket.off("deleteGame");
    socket.off("updateNumParticipants");
    socket.off("initGame");
    socket.off("gameUpdate");
}

// Mostra l'errore

function showError(msg, container){
    if(document.querySelector(".error") != null) return;
    let tmp = document.createElement("div");
    tmp.innerHTML = `<div class="error">${msg}</div>`;
    container.appendChild(tmp.children[0]);
    let divError = document.querySelector(".error");
    setTimeout(() => divError.remove(), 5000);
}

// Imposta la posizione dell'elemento html che rappresenta l'errore (ovviamente se esiste un errore)

function setPositionError(container){
    if(container == null) return;
    let error = container.querySelector(".error");

    if(error != null){
        error.style.position = "absolute";
        error.style.top = (container.getBoundingClientRect().bottom - error.clientHeight)+ "px";
        error.style.left = (container.getBoundingClientRect().right / 2 - error.clientWidth / 2) + "px";
    }

}
// Creazione di una classe scena del gioco
class Game extends Phaser.Scene{
    constructor(){
        // Nome della scena di gioco
        super("Game");
    }
    init(data){
        this.myAccount = data.myAccount;
        this.gameInfo = data.game;
        this.playersContainer = [];
        this.gameTeam = data.gameTeam;
        this.socket = data.socket;
        this.posPlayer = data.posPlayer;
        this.posBushes = data.posBushes;
        this.bushes = [];
        this.speed = 100;
        this.spect = data.spect;
        this.buttonListeners = [];
        this.bulletsGroup = this.physics.add.group({ allowGravity: false, collideWorldBounds: true });
        // Se l'utente sta guardando la partita inizializzo due eventi click per due pulsanti per cambiare il player da guardare
        if(this.spect){
            this.index = {indexTeam: 0, indexRow: 0};
            const precPlayer = document.querySelector(".prec_player");
            const succplayer = document.querySelector(".succ_player");
            this.funcPrecPlayer = () => this.switchPlayer("prec") ;
            this.funcSuccPlayer = () => this.switchPlayer("succ") ;
            precPlayer.addEventListener("click", this.funcPrecPlayer);
            succplayer.addEventListener("click", this.funcSuccPlayer);
        }
        else this.index = searchPlayer(this.myAccount.id, this.gameTeam);
        /* 
        Definisco le variabile che mi servono per tenere conto di una richiesta fatta al server senza ancora aver ricevuto
        (con le socket) il relativo evento
        */
        this.requestLeft = false;
        this.requestRight = false;
        this.requestTop = false;
        this.requestBottom = false;
        this.requestKeyUp = false;
        // Operazioni da fare quando la pagina non è visibile e quando ritorna ad essere visibile
        this.visibility = async () => {
            if(document.visibilityState == "hidden"){
                this.socket.off("orizzontalLeft");
                this.socket.off("orizzontalRight");
                this.socket.off("verticalTop");
                this.socket.off("verticalBottom");
                this.socket.off("updatePositionWeapon");
                this.socket.off("keyUp");
                this.socket.off("updatePosPlayer");
                this.socket.off("toShoot");
                this.socket.off("deleteBullet");
                this.socket.off("updatePosBullet");
            } 
            else if(document.visibilityState == "visible"){
                // Quando la pagina torna ad essere visbile vedo se per caso la partita è finita
                if(!(await this.recharge())) return; 
                this.socket.off("orizzontalLeft");
                this.socket.off("orizzontalRight");
                this.socket.off("verticalTop");
                this.socket.off("verticalBottom");
                this.socket.off("updatePositionWeapon");
                this.socket.off("keyUp");
                this.socket.off("updatePosPlayer");
                this.socket.off("toShoot");
                this.socket.off("deleteBullet");
                this.socket.off("updatePosBullet");
                this.setEventSocket();
            }
        };
        // Definisco una funzione anonima da usare quando la finestra cambia di dimensione
        this.functionResize = () => {
            // Cambia la dimensione della scena di gioco
            this.scale.resize(window.innerWidth, window.innerHeight);
            if(this.background != null ){
                this.background.x = window.innerWidth / 2;
                this.background.y = window.innerHeight / 2;
                this.background.setDisplaySize(window.innerWidth, window.innerHeight);
            }

            if(this.message != null){
                this.message.x = window.innerWidth / 2;
                this.message.y = window.innerHeight / 2;
            }

            if(this.spect){
                const leftButton = window.innerWidth - 40;
                const buttonSuccPlayer = document.querySelector(".succ_player");
                buttonSuccPlayer.style.left = `${leftButton}px`;
            }
            else{
                // Elimino i bottoni per poi li ricreo se la larghezza della finestra è inferiroe ai 800px
                deleteButtonGame(this.buttonListeners);
                createButtonGame();
                if(this.buttonListeners.length == 0) this.setCommand();
            }
        };
        window.addEventListener("resize", this.functionResize);
    }
    preload(){
        // Recupero le immagini che mi servono e gli associo una chiave
        this.load.image("player_team1", "assets/img/player_team1.png");
        this.load.image("player_team1_up", "assets/img/player_team1_up.png");
        this.load.image("player_team2", "assets/img/player_team2.png");
        this.load.image("player_team2_up", "assets/img/player_team2_up.png");
        this.load.image("weapon_right", "assets/img/weapon_right.png");
        this.load.image("weapon_left", "assets/img/weapon_left.png");
        this.load.image("weapon_up", "assets/img/weapon_up.png");
        this.load.image("weapon_down", "assets/img/weapon_down.png");
    }
    create() {
        // Crea i 4 player
        this.createPlayerGame(this.posPlayer[0][0], this.posPlayer[0][1], 0, 0);
        this.createPlayerGame(this.posPlayer[1][0], this.posPlayer[1][1], 0, 1);
        this.createPlayerGame(this.posPlayer[2][0], this.posPlayer[2][1], 1, 0);
        this.createPlayerGame(this.posPlayer[3][0], this.posPlayer[3][1], 1, 1);
        // Genera i cespugli
        this.generateBushes();
        if(this.spect){
            // Siccome siamo in fase di inizializzazione e siamo spettatori ci possono già essere dei bullet che vanno creati
            for(let i = 0; i < this.gameTeam.teams.length; i++){
                for(let j = 0; j < this.gameTeam.teams[i].length; j++){
                    for(let k = 0; k < this.gameTeam.teams[i][j].bullets.length; k++){
                        this.createBullet(this.gameTeam.teams[i][j].bullets[k], 1 - i);
                    }
                }
            }
            // Crea un contenitore per il noem del player e i suoi cuori recuperati dal server
            this.createContainerHeart(this.index.indexRow, 0, this.playersContainer[this.index.indexTeam * this.gameTeam.teams[this.index.indexTeam].length + this.index.indexRow].heart);
        }
        else{
            // Si inizializza un array di oggetti che fa riferimento ai bottoni (se la larghezza della finestra e minore di 800px)
            this.inputState = { left: false, right: false, up: false, down: false, r: false, s: false };
            // Inizialmente il numero di cuori è ugaule a 3
            const containerHearts = this.createContainerHeart(0, 0, 3);
            this.createContainerHeart(1, containerHearts.getBounds().right + 10, 3);
            // Inizializza se presenti gli elementi bottoni nel caso che la larghezza della finestra inferiore ai 800 px
            this.setCommand();
            // Creazione tasti di input
            this.cursors = this.input.keyboard.createCursorKeys();
            this.keyS = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
            this.keyR = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
        }

        // Limiti del mondo di gioco
        this.physics.world.setBounds(0, 0, 2000, 1000);

        // La telecamera segue il player e imposto anche i limiti in modo che non esca dal mondo di gioco  
        this.cameras.main.setBounds(0, 0, 2000, 1000);
        this.cameras.main.startFollow(this.playersContainer[this.index.indexTeam * this.gameTeam.teams[this.index.indexTeam].length + this.index.indexRow], false, 1, 1);
        // Registro l'evento che viene chiamato qaundo un oggetto esce dai limite del mondo in questo caso solo i bullet
        this.physics.world.on("worldbounds", body => { 
            const bullet = body.gameObject;
            if(bullet && bullet.id != undefined) this.deleteBullet(bullet.id);
        });
        // Registro l'evento che ad ogni cambiamento di posizione aggiorna se il player si muove il suo time stessa cosa per il bullet se esiste
        this.physics.world.on("worldstep", () => {
            for(let player of this.playersContainer){
                if(player != null && player.run) player.lastTimeUpdate++;
            }
            for(let i = 0; i < this.bulletsGroup.getChildren().length; i++){
                let bullet = this.bulletsGroup.getChildren()[i];
                if(bullet != null && bullet.flagLife) bullet.lastTimeUpdate++;
            }

        });

        const socket = this.socket;
        // Evento che vine chiamato quando un player viene colpito
        socket.on("hitPlayer", (indexTeam, indexRow, numHeart, idBullet) => {
            const playerContainer = this.playersContainer[indexTeam * this.gameTeam.teams[indexTeam].length + indexRow];
            // Controllo se il player colpito è quello che sto guardando o quello controllato dall'utente
            if((this.spect && this.index.indexTeam == indexTeam && this.index.indexRow == indexRow) 
                || (!this.spect && this.index.indexTeam == indexTeam)){

                if(numHeart < Math.ceil(numHeart)){
                    const oldContHeart = playerContainer.containerHearts.list[Math.ceil(numHeart)];
                    const heartLeft = this.add.circle(10, 10, 8, 0xff0000);
                    const heartCenter = this.add.triangle(8, 9, 2, 12, 18, 12, 18, 28, 0xff0000);
                    const halfHeartContainer = this.add.container(oldContHeart.x, 10, [heartLeft, heartCenter]).setDepth(200);
                    oldContHeart.destroy();
                    playerContainer.containerHearts.add(halfHeartContainer);
                }
                else{
                    // Il primo elemento contiene il "Tu"
                    playerContainer.containerHearts.list[numHeart + 1].destroy();
                    if(numHeart == 0) playerContainer.containerHearts.list[0].destroy();
                }
            }
            else{
                /*
                 In base al posizonamento del player i suoi cuori verrano sopra o in basso al player, questo vale per i palyer
                 non controllati dall'utente o per quelli che non guardiamo. Se esiste un container dei cuori lo eliminiamo 
                 cosi da aggiornarlo 
                */
                if(playerContainer.heartsContainer) playerContainer.remove(playerContainer.heartsContainer, true);
                const offsetY = playerContainer.body.y > 50 ? -50 : playerContainer.body.height;
                const containerHearts = this.add.container(0, offsetY);
                let container;
                containerHearts.setDepth(200);
                playerContainer.add(containerHearts);
                playerContainer.heartsContainer = containerHearts;

                for(let i = 0; i < Math.floor(numHeart); i++){
                    const heartLeft = this.add.circle(10, 10, 8, 0xff0000);
                    const heartRight = this.add.circle(20, 10, 8, 0xff0000);
                    const heartCenter = this.add.triangle(13, 9, 2, 12, 29, 12, 15, 28, 0xff0000);
                    container = this.add.container(i * 26 + (i + 1) * 10, 10, [heartLeft, heartRight, heartCenter]).setDepth(200);
                    containerHearts.add(container);
                }   
                if(numHeart < Math.ceil(numHeart)){
                    const heartLeft = this.add.circle(10, 10, 8, 0xff0000);
                    const heartCenter = this.add.triangle(8, 9, 2, 12, 18, 12, 18, 28, 0xff0000);
                    const halfHeartContainer = this.add.container(Math.floor(numHeart) * 26 + (Math.floor(numHeart)+1)*10, 10, [heartLeft, heartCenter]);
                    containerHearts.add(halfHeartContainer);
                }   
                // Dopo 5 secondi eliminiamo il container dei cuori
                setTimeout(() => containerHearts.destroy() , 5000);      
            }
        });
        // Evento che viene chiamato quando un player ha perso tutti i cuori
        socket.on("deletePlayer", idPlayer => {
        
            const index = searchPlayer(idPlayer, this.gameTeam);
            if(index.indexTeam == -1 || index.indexRow == -1) return;
            const playerToDelete = this.playersContainer[index.indexTeam * this.gameTeam.teams[index.indexTeam].length + index.indexRow];
            if(playerToDelete) {
                playerToDelete.destroy();
                this.playersContainer[index.indexTeam * this.gameTeam.teams[index.indexTeam].length + index.indexRow] = null;
                if(this.spect && index.indexTeam == this.index.indexTeam && index.indexRow == this.index.indexRow) this.switchPlayer("succ");
            }
            if(idPlayer == this.myAccount.id){
                // Creo il messaggio di "Sei stato eliminato" 
                const centerX = window.innerWidth / 2;
                const centerY = window.innerHeight / 2;
                this.background = this.add.rectangle(centerX, centerY, window.innerWidth, window.innerHeight, 0x000000, 0.6);
                this.background.setDepth(1000);
                // Lo sfondo non deve muoversi
                this.background.setScrollFactor(0);
                // Si imposta il testo al centro
                this.message = this.add.text(centerX, centerY, "Sei stato eliminato", { fontSize: "48px",
                    color: "red", align: "center", }).setOrigin(0.5);
                this.message.setDepth(1001);
                this.message.setScrollFactor(0);
            }

        });
        // Evento che viene chiamato quando la partita finisce 
        socket.on("endGame", (teamWin, teamLose, games) => { 
            // Si rimuovono tutti gli eventi e si eliminano tutti i bullet e si fermano i player che si muovevano
            this.physics.world.off("worldstep");
            this.physics.world.off("worldbounds");
            document.removeEventListener("visibilitychange", this.visibility);
            this.setOffEventSocket();
            this.deleteAllBullets();
            for(let player of this.playersContainer){
                if(player == null) continue;
                // Si imposta la velocita x,y del corpo fisico del player a 0
                player.body.setVelocity(0, 0);
            }
            // Se si sta guardando la partita si eliminano i relativi pulsanti e eventi e 
            if(this.spect){
                const precPlayer = document.querySelector(".prec_player");
                const succplayer = document.querySelector(".succ_player");
                
                precPlayer.removeEventListener("click", this.funcPrecPlayer);
                succplayer.removeEventListener("click", this.funcSuccPlayer);
                precPlayer.remove();
                succplayer.remove();
                // Si elimina l'evento resize
                window.removeEventListener("resize", this.functionResize);
                this.game.destroy(true);
                document.removeEventListener("visibilitychange", this.visibility);
                
                createHomePage(games, this.myAccount, socket);
            }
            else{
                const index = searchPlayer(this.myAccount.id, this.gameTeam);
                const centerX = window.innerWidth / 2;
                const centerY = window.innerHeight / 2;
                if(this.background != null) this.background.destroy();
                this.background = this.add.rectangle(centerX, centerY, window.innerWidth, window.innerHeight, 0x000000, 0.6);
                this.background.setDepth(1000);
                this.background.setScrollFactor(0);
                // Si distrugge un messaggio precedente
                if(this.message != null) this.message.destroy();
                if(index.indexTeam == teamWin - 1) {
                    this.message = this.add.text(centerX, centerY, "Hai vinto", { fontSize: "48px", color: "green", align: "center"});
                }
                else{
                    this.message = this.add.text(centerX, centerY, "Hai perso", { fontSize: "48px", color: "red", align: "center"});
                }
                this.message.setOrigin(0.5);
                this.message.setDepth(1001);
                this.message.setScrollFactor(0);

                // Dopo 10 secondi scompare la mappa della partita e si ritorna nuovamente alla home
                setTimeout(() => {
                    deleteButtonGame(this.buttonListeners);
                    // Si elimina l'evento resize
                    window.removeEventListener("resize", this.functionResize);
                    this.game.destroy(true);
                    createHomePage(games, this.myAccount, socket);
                }, 10000);
            }

        });
        // Si registrano eventi socket
        this.setEventSocket();
        // Si registra l'evento della finestar che cambia visbilità
        document.addEventListener("visibilitychange", this.visibility);
    }
    /* 
    Chiamato 60 volte al secondo si controlla che se l'utente non è uno spettatore si controlla se ha premuto pulsanti, 
    o non li ha premuti e si manda  una richiesta al server
    */
    update(){
        for(let [index, player] of this.playersContainer.entries()){
            if(player == null) continue;
            if(!this.spect && index == this.index.indexTeam * this.gameTeam.teams[this.index.indexTeam].length + this.index.indexRow) {
                const isLeft = this.inputState.left || this.cursors.left.isDown;
                const isRight = this.inputState.right || this.cursors.right.isDown;
                const isUp = this.inputState.up || this.cursors.up.isDown;
                const isDown = this.inputState.down || this.cursors.down.isDown;
                const isR = this.inputState.r || this.keyR.isDown;
                const isS = this.inputState.s || Phaser.Input.Keyboard.JustDown(this.keyS);

                if(isR && (isRight || isLeft || isUp || isDown )){
                    sendRequest(`/game/${this.gameInfo.id}/keyDown`,"POST", {idAccount: this.myAccount.id, 
                                opPos: {"arrowleft": isLeft, "arrowright": isRight, "arrowup": isUp, "arrowdown": isDown, 
                                "r": true}});
                    
                }
                else if(!this.requestLeft && player.state != "orizzontalLeft" && isLeft){
                    sendRequest( `/game/${this.gameInfo.id}/keyDown`,"POST", {idAccount: this.myAccount.id, opPos: {"arrowleft": true},
                    lastTimeUpdate: player.lastTimeUpdate});
                    this.requestLeft = true;
                }
                else if(!this.requestRight && player.state != "orizzontalRight" && isRight){
                    sendRequest( `/game/${this.gameInfo.id}/keyDown`,"POST", {idAccount: this.myAccount.id, opPos: {"arrowright": true},
                    lastTimeUpdate: player.lastTimeUpdate});
                    this.requestRight = true;
                } 
                else if(!this.requestTop && player.state != "verticalTop" && isUp){
                    sendRequest( `/game/${this.gameInfo.id}/keyDown`,"POST", {idAccount: this.myAccount.id, opPos: {"arrowup": true},
                    lastTimeUpdate: player.lastTimeUpdate});
                    this.requestTop = true;
                }
                else if(!this.requestBottom && player.state != "verticalBottom" && isDown){
                    sendRequest( `/game/${this.gameInfo.id}/keyDown`,"POST", {idAccount: this.myAccount.id, opPos: {"arrowdown": true},
                    lastTimeUpdate: player.lastTimeUpdate});
                    this.requestBottom = true;
                }
                else if(!this.requestKeyUp && player.state != "" && !isLeft && !isRight && !isUp && !isDown){

                    sendRequest( `/game/${this.gameInfo.id}/keyUp`,"POST", {idAccount: this.myAccount.id,
                        lastTimeUpdate: player.lastTimeUpdate });
                        this.requestKeyUp = true;
                        player.body.setVelocity(0, 0);
                }
                if(isS){
                    sendRequest( `/game/${this.gameInfo.id}/keyDown`,"POST", {idAccount: this.myAccount.id, opPos: {"s": true},
                        lastTimeUpdate: player.lastTimeUpdate });
                    this.inputState.s = false;
                }
            }
            /*
            Nel caso in cui ci sia una differenza tra posizione del player del client e quella del server ci fidiamo di 
            quella del serve e facciamo una mdoifica usando la tecnica di interpolazione per non fare scatti
            */
            const diffX = player.posDiff.x;
            const diffY = player.posDiff.y;
            if(Math.abs(diffX) > 10 || Math.abs(diffY) > 10) {
                player.x += diffX;
                player.y += diffY;
                player.posDiff.x = 0;
                player.posDiff.y = 0;
            }
            else{
                const interpolation = 0.1;
                player.x += diffX * interpolation;
                player.y += diffY * interpolation;
                player.posDiff.x -= diffX * interpolation;
                player.posDiff.y -= diffY * interpolation;
                if(Math.abs(player.posDiff.x) < 0.1 && Math.abs(player.posDiff.y) < 0.1) {
                    player.x += player.posDiff.x;
                    player.y += player.posDiff.y;
                    player.posDiff.x = 0;
                    player.posDiff.y = 0;
                }
            }
        }
    }
    // Funzione chiamata quando lo spettatore clicca sui tasti per guardare un altro player
    async switchPlayer(op){
        const oldPlayer = this.playersContainer[this.index.indexTeam * this.gameTeam.teams[this.index.indexTeam].length + this.index.indexRow];
        let indexPlayer = this.index.indexTeam * this.gameTeam.teams[this.index.indexTeam].length + this.index.indexRow;
        let player = null;
        while(player == null){
            if(op == "prec" && indexPlayer > 0) indexPlayer--;
            else if(op == "prec") indexPlayer = this.gameTeam.teams.length * this.gameTeam.teams[this.index.indexTeam].length - 1;

            if(op == "succ" && indexPlayer < this.gameTeam.teams.length * this.gameTeam.teams[this.index.indexTeam].length - 1) indexPlayer++;
            else if(op == "succ") indexPlayer = 0;

            player = this.playersContainer[indexPlayer];

        }
        this.index.indexTeam = Math.floor(indexPlayer / 2);
        this.index.indexRow = indexPlayer % this.gameTeam.teams[this.index.indexTeam].length;
        // Ferma la camera prima di cambiare il player che la camera seguirà
        this.cameras.main.stopFollow();
        this.cameras.main.startFollow(player, false, 1, 1);
        if(oldPlayer != null) oldPlayer.containerHearts.destroy();
        const numHeart = (await sendRequest(`/${this.gameInfo.id}/heart`, "POST", {index: {indexTeam: this.index.indexTeam, indexRow: this.index.indexRow}})).heart;
        if(numHeart > 0) this.createContainerHeart(this.index.indexRow, 0, numHeart);
    }
    // Imposta gli eventi per i bottoni (nel caso in cui la larghezza della finestra sia inferiore ai 800 px)
    setCommand() {
        const mapCommand = (classCommand, key, isWeapon = false, isClick = false) => {
            const command = document.querySelector(classCommand);
            if(command == null) return;

            const activate = (event) => {
                event.preventDefault();
                this.inputState[key] = true;
                if(isWeapon) this.inputState.r = true;
            };
            const deactivate = (event) => {
                event.preventDefault();
                this.inputState[key] = false;
                if(isWeapon) this.inputState.r = false;
            };

            if(isClick) command.addEventListener("click", activate);
            else {
                command.addEventListener("mousedown", activate);
                command.addEventListener("touchstart", activate);
                command.addEventListener("mouseup", deactivate);
                command.addEventListener("touchend", deactivate);
                window.addEventListener("mouseup", deactivate);
                window.addEventListener("touchend", deactivate);
            }

            this.buttonListeners.push({ element: command, activate, deactivate });
        };

        mapCommand(".command_player > .command_top", "up", false, false);
        mapCommand(".command_player > .command_bottom", "down", false, false);
        mapCommand(".command_player > .command_left", "left", false, false);
        mapCommand(".command_player > .command_right", "right", false, false);
        mapCommand(".shoot_button", "s", false, true);
        mapCommand(".command_weapon > .command_top", "up", true, false);
        mapCommand(".command_weapon > .command_bottom", "down", true, false);
        mapCommand(".command_weapon > .command_left", "left", true, false);
        mapCommand(".command_weapon > .command_right", "right", true, false);
    }
    // Crea lo sprite del player e l'arma e inizializza tutte le variabili che riguaradno il player
    createPlayerGame(x, y, indexTeam, indexRow){ 
        let playerSprite = null;
        if(indexTeam == 0) playerSprite = this.add.sprite(0, 0, "player_team1").setOrigin(0,0).setDepth(2);
        else if(indexTeam == 1) playerSprite = this.add.sprite(0, 0, "player_team2").setOrigin(0,0).setDepth(2);
        const weapon = this.add.sprite(7, 59, "weapon_right").setOrigin(0,0).setDepth(3);
        // Mi serve per le gestire le collisioni
        const hitboxes = [];

        // Corpo
        const bodyHitbox = this.add.rectangle(15, 50, 40, 30, 0x000000, 0).setOrigin(0,0); 
        this.physics.add.existing(bodyHitbox);
        bodyHitbox.body.setAllowGravity(false);
        hitboxes.push(bodyHitbox);

        // Testa
        const headHitbox = this.add.rectangle(18, 10, 33, 33, 0x000000, 0).setOrigin(0,0);
        this.physics.add.existing(headHitbox);
        headHitbox.body.setAllowGravity(false);
        hitboxes.push(headHitbox);

        // Gambe
        const legLeftHitbox = this.add.rectangle(21, 77, 10, 25, 0x000000, 0).setOrigin(0,0);
        this.physics.add.existing(legLeftHitbox);
        legLeftHitbox.body.setAllowGravity(false);
        hitboxes.push(legLeftHitbox);
        const legRightHitbox = this.add.rectangle(39, 77, 10, 25, 0x000000, 0).setOrigin(0,0);
        this.physics.add.existing(legRightHitbox);
        legRightHitbox.body.setAllowGravity(false);
        hitboxes.push(legRightHitbox);

        // Collo
        const neck = this.add.rectangle(30, 42, 9, 10, 0x000000, 0).setOrigin(0,0);
        this.physics.add.existing(neck);
        neck.body.setAllowGravity(false);
        hitboxes.push(neck);
        // Capelli
        const hair = this.add.rectangle(13, 0, 43, 28, 0x000000, 0).setOrigin(0,0);
        this.physics.add.existing(hair);
        hair.body.setAllowGravity(false);
        hitboxes.push(hair);
       
        // Braccia
        const armLeft = this.add.rectangle(0, 50, 15, 36, 0x000000, 0).setOrigin(0,0);
        this.physics.add.existing(armLeft);
        armLeft.body.setAllowGravity(false);
        hitboxes.push(armLeft);
        const armRight = this.add.rectangle(55, 50, 15, 36, 0x000000, 0).setOrigin(0,0);
        this.physics.add.existing(armRight);
        armRight.body.setAllowGravity(false);
        hitboxes.push(armRight);

        const player = this.add.container(x, y, [playerSprite, weapon, ...hitboxes]).setDepth(3);
        this.playersContainer.push(player);
        player.precState = "right";
        player.state = "";
        player.direction = "orizzontalRight";
        player.lastTimeUpdate = 0;
        player.lastTimeUpdateServer = 0;
        player.bullets = [];
        player.nBullet = 0;
        player.rotateWeapon = 0;
        player.directionX = 1;
        player.directionY = 1;
        player.run = false;
        player.index = {indexTeam: indexTeam, indexRow: indexRow};
        player.id = this.gameTeam.teams[indexTeam][indexRow].id;
        player.posDiff = { x: 0, y: 0 };
        this.physics.add.existing(player);
        this.physics.add.existing(playerSprite);
        player.body.setSize(106,103);
        player.body.setOffset(0,0);
        player.body.setCollideWorldBounds(true);
        // Nel caso di uno spettatore si aggiornano già le posizione aggiornate dal serve visto che la partita probabilmente e iniziata da un pò
        if(this.spect){
            player.heart = this.gameTeam.teams[indexTeam][indexRow].heart;
            player.lastTimeUpdateServer = this.gameTeam.teams[indexTeam][indexRow].numFrame;
            player.rotateWeapon = this.gameTeam.teams[indexTeam][indexRow].rotateWeapon;
            if(player.direction != this.gameTeam.teams[indexTeam][indexRow].direction){
                player.direction = this.gameTeam.teams[indexTeam][indexRow].direction;
                player.run = this.gameTeam.teams[indexTeam][indexRow].run;
                if(this.gameTeam.teams[indexTeam][indexRow].run) this.updatePosition(player, this.gameTeam.teams[indexTeam][indexRow].direction, true);
                else{
                    this.updatePosition(player, this.gameTeam.teams[indexTeam][indexRow].direction, false);
                    this.updatePosition(player, "", false);
                }
            }
            this.setRotateWeapon(player, player.rotateWeapon);
            /*
            Nel caso in cui il player è già stato eliminato cambio il suo index (prima o poi incontrero un player non eliminato e sarà quello che lo spettatore guarderà per primo)
            */
            if(player.heart <= 0){
                player.destroy();
                this.playersContainer[indexTeam * this.gameTeam.teams[indexTeam].length + indexRow] = null;
                if(this.index.indexTeam == indexTeam && this.index.indexRow == indexRow){
                    this.index.indexTeam = -1;
                    this.index.indexRow = -1;
                }
            }
            else if(this.index.indexTeam == -1 && this.index.indexRow == -1){
                this.index.indexTeam = indexTeam;
                this.index.indexRow = indexRow;
            }
            player.nBullet = this.gameTeam.teams[indexTeam][indexRow].nBullet;
        }
    }
    // Generà un nuovo bullet
    generateBullet(player, otherTeam){
        let weapon = null; 
        if(player.direction == "verticalTop") weapon = player.list[0];
        else weapon = player.list[1];
        let bulletX;
        let bulletY;
        // Calcolo le coordinate x e y iniziali del bullet
        if(player.direction == "orizzontalLeft") {
            bulletX = player.body.x - 5;
            const pivotY = player.y + weapon.y - weapon.displayOriginY;
            if(player.rotateWeapon < 0) bulletY = pivotY + Math.sin(weapon.rotation) + 4 * (-player.rotateWeapon) / 20 ;
            else bulletY = pivotY + Math.sin(weapon.rotation);
            bulletY += 6;
        } 
        else if(player.direction == "orizzontalRight") {
            const pivotX = player.x + weapon.x - weapon.displayOriginX;
            const pivotY = player.y + weapon.y - weapon.displayOriginY;
            const distance = weapon.displayWidth; 
            bulletX = pivotX + Math.cos(weapon.rotation) * distance;
            if(player.rotateWeapon < 0) bulletY = pivotY + Math.sin(weapon.rotation) * distance + 4 * (-player.rotateWeapon) /20 ;
            else bulletY = pivotY + Math.sin(weapon.rotation) * distance;
            bulletY += 6;
        } 
        else if(player.direction == "verticalTop"){
            const pivotX = player.x + weapon.x - weapon.displayOriginX;
            bulletY = player.y + weapon.y;
            if(player.rotateWeapon < 0) bulletX = pivotX + Math.cos(weapon.rotation) + 6;
            else bulletX = pivotX + 6;
        }
        else if(player.direction == "verticalBottom"){
            const pivotX = player.x + weapon.x - weapon.displayOriginX;
            bulletY = player.y + weapon.y + weapon.displayHeight;
            if(player.rotateWeapon > 0) bulletX = pivotX + weapon.displayOriginX + 2.5 * (20 - player.rotateWeapon) / 10;
            else bulletX = pivotX + weapon.displayOriginX + Math.cos(weapon.rotation) + 6 + 4 * (-player.rotateWeapon) / 20;        
        }
        // In base alla posizione del player (orizzontale verticale) cambio la dimensione dle bullet
        let bullet = null;
        if(player.direction == "orizzontalLeft" || player.direction == "orizzontalRight") bullet = this.add.rectangle(bulletX, bulletY, 10, 5, 0xff0000);
        else if(player.direction == "verticalTop" || player.direction == "verticalBottom") bullet = this.add.rectangle(bulletX, bulletY, 5, 10, 0xff0000);
        
        bullet.setOrigin(0.5, 0.5);
        this.physics.add.existing(bullet);
        this.bulletsGroup.add(bullet);
        player.bullets.push(bullet);
        player.nBullet++;
        bullet.id = player.id +";"+ player.nBullet;
        bullet.lastTimeUpdate = player.lastTimeUpdate;
        // Se è stato l'utente a generare il bullet si manda una richiesta al server che contiene la psoizione inziale del bullet 
        if(player.id == this.myAccount.id) sendRequest(`/game/${this.gameInfo.id}/generateBullet`,"POST", { idAccount: this.myAccount.id, x: bulletX, y: bulletY, lastTimeUpdate: player.lastTimeUpdate});
        bullet.body.allowGravity = false;
        //In base alla posizione del player si imposta la velocità corretta del bullet
        if(player.direction == "orizzontalLeft"){
            const directionY = player.rotateWeapon != 0 ? -1 : 1; 
            bullet.body.setVelocity(player.directionX * Math.cos(weapon.rotation) * 300, directionY * 
                                    Math.sin(weapon.rotation) * 300);
        }
        else if(player.direction == "orizzontalRight"){
            bullet.body.setVelocity(Math.cos(weapon.rotation) * 300, Math.sin(weapon.rotation) * 300);
        }
        else if(player.direction == "verticalTop"){
            bullet.body.setVelocity(Math.sin(weapon.rotation) * 300, player.directionY * Math.cos(weapon.rotation) * 300);
        }
        else if(player.direction == "verticalBottom"){
            const directionX = player.rotateWeapon > 0 ? -1: -1;
            bullet.body.setVelocity(directionX * Math.sin(weapon.rotation) * 300, Math.cos(weapon.rotation) * 300);
        }

        bullet.rotation = weapon.rotation;
        bullet.flagLife = true;
        const playersTarget = [];
        // Si ottengono gli elementi hitbox da usare come collisioni (ovviamente solo quel del team avversario)
        for(let i = 0; i < this.gameTeam.teams[otherTeam].length; i++){
            const playercontainer = this.playersContainer[otherTeam * this.gameTeam.teams[otherTeam].length + i];
            if(playercontainer == null) continue;
            const playerHitbox = this.physics.add.group();
            // Si parte da due perché i primi elementi sono il personaggio e l'arma
            for(let j = 2; j < playercontainer.list.length; j++){
                const hitBox = playercontainer.list[j];
                hitBox.index = i;
                hitBox.id = this.gameTeam.teams[otherTeam][i].id;
                playerHitbox.add(hitBox);
            }
            playersTarget.push(playerHitbox);
        }
        // Si imposta l'evento che viene chiamato quando il bullet colpisce il player
        const collider = this.physics.add.overlap(bullet, playersTarget, (bullet, target) => {
            // Si controlla
            if(!bullet.flagLife || bullet.id.split(";")[0] == target.id) return;
            bullet.flagLife = false;
            // Si disabilita la fisica
            if(bullet.body != null) bullet.body.enable = false;
            // Si rimuove la collisione
            this.physics.world.removeCollider(collider);
            // Se non sei uno spettatore e sei l'utente che ha generato il bullet mandi la richiesta al server di aver colpito il player
            if(!this.spect && bullet.id.split(";")[0] == this.myAccount.id) {
                sendRequest(`/game/${this.gameInfo.id}/hit`,"POST", { idAccount: this.myAccount.id, index: { indexTeam: otherTeam,
                            indexRow: target.index}, bulletId: bullet.id});
            }
            this.deleteBullet(bullet.id);
        });

        bullet.body.setCollideWorldBounds(true);
        bullet.body.onWorldBounds = true;
    }

    // Si elimina il bullet in base al suo id
    
    deleteBullet(bulletId){
        const bullets = this.bulletsGroup.getChildren();
        const bulletIndex = bullets.findIndex(bullet => bullet.id == bulletId);
        if(bulletIndex == -1) return;

        const bullet = bullets[bulletIndex];
        const idPlayer = bullet.id.split(";")[0];
        bullet.destroy();
        this.bulletsGroup.remove(bullet, true, true);
        const index = searchPlayer(idPlayer, this.gameTeam);
        const player = this.playersContainer[index.indexTeam * this.gameTeam.teams[index.indexTeam].length + index.indexRow];
        const bulletIndexPlayer = player.bullets.findIndex(bullet => bullet.id == bulletId);
        if(bulletIndexPlayer == -1) return;
        player.bullets.splice(bulletIndexPlayer, 1);
    }

    // Si eliminano tutti i bullets

    deleteAllBullets() {
        this.bulletsGroup.getChildren().forEach( bullet => {
            if(bullet == null) return;
            if(bullet.body != null) bullet.body.enable = false;
            bullet.flagLife = false;
            bullet.destroy() 
        });
        this.bulletsGroup.clear(true, true); 

        for(let player of this.playersContainer){
            if(player == null) continue;
            
            player.bullets.splice(0, player.bullets.length);
        }
        
    }

    // Si impostano gli eventi delle socket che ci interessano per il gioco
    
    setEventSocket(){

        const socket = this.socket;
        // Il palyer si muove verso sinistra
        socket.on("orizzontalLeft", idPlayer => {
            if(this.myAccount.id == idPlayer && this.requestLeft == false) return;
            else if(this.myAccount.id == idPlayer) this.requestLeft = false;
            const index = searchPlayer(idPlayer, this.gameTeam);
            const player = this.playersContainer[index.indexTeam* this.gameTeam.teams[index.indexTeam].length + index.indexRow];
            player.direction = "orizzontalLeft";
            player.run = true;
            this.updatePosition(player, player.direction, true);
        });
        // Il player si posiziona verso destra
        socket.on("orizzontalRight", idPlayer => {
            if(this.myAccount.id == idPlayer && this.requestRight == false) return;
            else if(this.myAccount.id == idPlayer) this.requestRight = false;
            const index = searchPlayer(idPlayer, this.gameTeam);
            const player = this.playersContainer[index.indexTeam* this.gameTeam.teams[index.indexTeam].length + index.indexRow];
            player.direction = "orizzontalRight";
            player.run = true;
            this.updatePosition(player, player.direction, true);
        });
        // Il palyer si muove verso l'alto
        socket.on("verticalTop", idPlayer => {
            if(this.myAccount.id == idPlayer && this.requestTop == false) return;
            else if(this.myAccount.id == idPlayer) this.requestTop = false;
            const index = searchPlayer(idPlayer, this.gameTeam);
            const player = this.playersContainer[index.indexTeam* this.gameTeam.teams[index.indexTeam].length + index.indexRow];
            player.direction = "verticalTop";
            player.run = true;
            this.updatePosition(player, player.direction, true);
        });
        // Il player si muove verso il basso
        socket.on("verticalBottom", idPlayer => { 
            if(this.myAccount.id == idPlayer && this.requestBottom == false) return;
            else if(this.myAccount.id == idPlayer) this.requestBottom = false;
            const index = searchPlayer(idPlayer, this.gameTeam);
            const player = this.playersContainer[index.indexTeam* this.gameTeam.teams[index.indexTeam].length + index.indexRow];
            player.direction = "verticalBottom";
            player.run = true;
            this.updatePosition(player, player.direction, true);
        });
        // Rilascio tasto fermo il player
        socket.on("keyUp", (idPlayer, posPlayer, time) => {
            if(this.myAccount.id == idPlayer && this.requestKeyUp == false) return;
            else if(this.myAccount.id == idPlayer) this.requestKeyUp = false;
            const index = searchPlayer(idPlayer, this.gameTeam);
            const playerUpdate = this.playersContainer[index.indexTeam* this.gameTeam.teams[index.indexTeam].length + index.indexRow];
            if(playerUpdate.lastTimeUpdateServer > time) return;
    
            const dx = posPlayer[0] - playerUpdate.x;
            const dy = posPlayer[1] - playerUpdate.y;
    
            playerUpdate.posDiff.x = dx;
            playerUpdate.posDiff.y = dy;
            playerUpdate.lastTimeUpdateServer = time;
            playerUpdate.lastTimeUpdate = time;
            playerUpdate.run = false;
            this.updatePosition(playerUpdate, "", false);
        });
        // Aggiorno la posizione dei player
        socket.on("updatePosPlayer", (idPlayer, posPlayer, time, direction) => {
            const index = searchPlayer(idPlayer, this.gameTeam);
            const playerUpdate = this.playersContainer[index.indexTeam* this.gameTeam.teams[index.indexTeam].length + index.indexRow];
            if(playerUpdate.lastTimeUpdateServer > time) return;
            if(time > playerUpdate.lastTimeUpdate){
                playerUpdate.x = posPlayer[0];
                playerUpdate.y = posPlayer[1];
                playerUpdate.lastTimeUpdate = time;
                return;
            }
            let delay = playerUpdate.lastTimeUpdate - time;
            
            let predictedX = posPlayer[0];
            let predictedY = posPlayer[1];

            if(direction == "orizzontalLeft") predictedX -= this.speed/60 * delay;
            else if(direction == "orizzontalRight") predictedX += this.speed/60 * delay;
            else if(direction == "verticalTop") predictedY -= this.speed/60 * delay;
            else if(direction == "verticalBottom") predictedY += this.speed/60 * delay;
            
            if(Math.abs(playerUpdate.x - predictedX) > 5) playerUpdate.x = predictedX;
            if(Math.abs(playerUpdate.y - predictedY) > 5) playerUpdate.y = predictedY;
            
            playerUpdate.lastTimeUpdateServer = time;
        });
        // Evento che aggiorna la posizione dell'arma del player
        socket.on("updatePositionWeapon", (idPlayer, rotateWeapon) => {
            const index = searchPlayer(idPlayer, this.gameTeam);
            if(index.indexTeam == -1 || index.indexRow == -1) return;
            const player = this.playersContainer[index.indexTeam* this.gameTeam.teams[index.indexTeam].length + index.indexRow];
            this.setRotateWeapon(player, rotateWeapon);
        });
        // Evento che elimina il bullet
        socket.on("deleteBullet", bulletId => this.deleteBullet(bulletId) );
        // Evento che aggiorna la posione del bullet
        socket.on("updatePosBullet", (bulletX, bulletY, bulletId, time, velocityX, velocityY) => {
            const bullets = this.bulletsGroup.getChildren();
            const bulletIndex = bullets.findIndex(bullet => bullet.id == bulletId);
            
            if(bulletIndex == -1) return;

            const bullet = bullets[bulletIndex];
            if(time > bullet.lastTimeUpdate){
                bullet.lastTimeUpdate = time;
                bullet.x = bulletX;
                bullet.y = bulletY;
            }
            else{
                bullet.x = (bullet.lastTimeUpdate - time) * velocityX / 60 + bulletX;
                bullet.y = (bullet.lastTimeUpdate - time) * velocityY / 60 + bulletY;
            }
        });
        // Evento che viene attivato quando il player preme il tasto s che genera un nuovo bullet
        socket.on("toShoot", idPlayer => {
            const index = searchPlayer(idPlayer, this.gameTeam);
            if(index.indexTeam == -1 || index.indexRow == -1) return;

            const player = this.playersContainer[index.indexTeam* this.gameTeam.teams[index.indexTeam].length + index.indexRow];
            this.generateBullet(player, 1 - index.indexTeam);
        
        });
    }
    // Elimina gli eventi della partita
    setOffEventSocket(){
        const socket = this.socket;
        socket.off("orizzontalLeft");
        socket.off("orizzontalRight");
        socket.off("verticalTop");
        socket.off("verticalBottom");
        socket.off("toShoot");
        socket.off("hitPlayer");
        socket.off("deletePlayer");
        socket.off("endGame");
        socket.off("updatePosPlayer");
        socket.off("updatePositionWeapon");
        socket.off("keyUp");
        socket.off("deleteBullet");
        socket.off("updatePosBullet");
    }
    // Crea un bullet
    createBullet(createBullet, otherTeam){
        let bullet = null;
        if(createBullet.direction == "orizzontalLeft" || createBullet.direction == "orizzontalRight") bullet = this.add.rectangle(createBullet.x, createBullet.y, 10, 5, 0xff0000);
        else if(createBullet.direction == "verticalTop" || createBullet.direction == "verticalBottom") bullet = this.add.rectangle(createBullet.x, createBullet.y, 5, 10, 0xff0000);
        bullet.setOrigin(0.5, 0.5);
        this.physics.add.existing(bullet);
        this.bulletsGroup.add(bullet);
        const idPlayer = createBullet.id.split(";")[0];
        const index = searchPlayer(idPlayer, this.gameTeam);
        const player = this.playersContainer[index.indexTeam * this.gameTeam.teams[index.indexTeam].length + index.indexRow];
        bullet.id = createBullet.id;
        player.bullets.push(bullet);
        bullet.lastTimeUpdate = createBullet.numFrame;
        bullet.body.allowGravity = false;
        bullet.body.setVelocity(createBullet.velocityX, createBullet.velocityY);
        bullet.angle = createBullet.rotateWeapon;
        bullet.flagLife = true;
        const playersTarget = [];

        for(let i = 0; i < this.gameTeam.teams[otherTeam].length; i++){
            let player = null;
            const playerContainer = this.playersContainer[otherTeam * this.gameTeam.teams[otherTeam].length + i];
            if(playerContainer == null) continue;
            if(playerContainer.direction == "verticalTop") player = playerContainer.list[1];
            else player = playerContainer.list[0];
            playersTarget.push(player);
            playersTarget[i].index = i;
            playersTarget[i].id = this.gameTeam.teams[otherTeam][i].id;
        }
        const collider = this.physics.add.overlap(bullet, playersTarget, (bullet, target) => {
            if(!bullet.flagLife || idPlayer == target.id) return;
            bullet.flagLife = false;
            if(bullet.body) bullet.body.enable = false;

            this.physics.world.removeCollider(collider);
            this.deleteBullet(bullet.id);
        });

        bullet.body.setCollideWorldBounds(true);
        bullet.body.onWorldBounds = true;
    }
    // Si imposta la rotazione dell'arma
    setRotateWeapon(player, rotateWeapon){
        let weapon = null;
        if(player.direction == "verticalTop") weapon = player.list[0];
        else weapon = player.list[1];
        if(player.direction == "orizzontalRight" || player.direction == "orizzontalLeft"){
            
            if((rotateWeapon >= 0 && player.direction == "orizzontalRight") || (rotateWeapon >= 0 && 
                player.direction == "orizzontalLeft")) weapon.setOrigin(0, 0.5*rotateWeapon/20); 
            else if((rotateWeapon < 0 && player.direction == "orizzontalRight") || (rotateWeapon < 0 && 
                player.direction == "orizzontalLeft")) weapon.setOrigin(0.1*Math.abs(rotateWeapon)/20, -0.5*Math.abs(rotateWeapon)/20);
            
        }
        else if(player.direction == "verticalTop" || player.direction == "verticalBottom"){

            if((rotateWeapon >= 0 && player.direction == "verticalBottom") || (rotateWeapon >= 0 && 
                player.direction == "verticalTop")) weapon.setOrigin(-1 * rotateWeapon / 20,  0.1 * rotateWeapon / 20);
            else if((rotateWeapon < 0 && player.direction == "verticalBottom") || (rotateWeapon < 0 && 
                player.direction == "verticalTop")) weapon.setOrigin(1 * Math.abs(rotateWeapon) / 20, 0.1 * Math.abs(rotateWeapon) / 20);
            
        }
        weapon.angle = rotateWeapon; 
        player.rotateWeapon = rotateWeapon;
    }
    // Si recupera dal server dati che riguardano la partita
    async recharge(){
        const res = await sendRequest(`/recover/${this.gameInfo.id}`,"GET","");
        if(res.statusCode == 0) return false;
        const gameTeam = res.gameTeam;
        for(let i = 0; i < gameTeam.teams.length; i++){
            for(let j = 0; j < gameTeam.teams[i].length; j++){
                const playerUpdate = this.playersContainer[i*gameTeam.teams[i].length +j];
                if(playerUpdate == null) continue;
                if(playerUpdate.lastTimeUpdateServer > gameTeam.teams[i][j].numFrame) continue;
                
                playerUpdate.x = gameTeam.teams[i][j].pos[0];
                playerUpdate.y = gameTeam.teams[i][j].pos[1];
                
                let predictedX = gameTeam.teams[i][j].pos[0];
                let predictedY = gameTeam.teams[i][j].pos[1];
                playerUpdate.x = predictedX;
                playerUpdate.y = predictedY;
                playerUpdate.lastTimeUpdateServer = gameTeam.teams[i][j].numFrame;
                playerUpdate.rotateWeapon = gameTeam.teams[i][j].rotateWeapon;
                if(playerUpdate.direction != gameTeam.teams[i][j].direction){
                    playerUpdate.direction = gameTeam.teams[i][j].direction;
                    playerUpdate.run = gameTeam.teams[i][j].run;
                    if(gameTeam.teams[i][j].run) this.updatePosition(playerUpdate, gameTeam.teams[i][j].direction, true);
                    else{
                        this.updatePosition(playerUpdate, gameTeam.teams[i][j].direction, false);
                        this.updatePosition(playerUpdate, "", false);
                    }
                }
                this.setRotateWeapon(playerUpdate, playerUpdate.rotateWeapon);
                for(let k = 0; k < playerUpdate.bullets.length; k++){
                    let deleteBullet = true;
                    for(let l = 0; l < gameTeam.teams[i][j].bullets.length; l++){
                        if(playerUpdate.bullets[k].id == gameTeam.teams[i][j].bullets[l].id){
                            deleteBullet = false;
                            gameTeam.teams[i][j].bullets[l].existsClient = true;
                            break;
                        }
                    }
                    if(deleteBullet) this.deleteBullet(playerUpdate.bullets[k].id);
                }
                for(let k = 0; k < gameTeam.teams[i][j].bullets.length; k++){
                    if(gameTeam.teams[i][j].bullets[k].existsClient == undefined){
                        this.createBullet(gameTeam.teams[i][j].bullets[k], 1 - i);
                    }
                }
                playerUpdate.nBullet = gameTeam.teams[i][j].nBullet;
            }
        }
        return true;
    }
    // Crea il container che contiene il username del player e i cuori
    createContainerHeart(indexPlayer, offsetX, numHeart = 3) {
        let text = null;
        if(indexPlayer == this.index.indexRow && !this.spect) text = this.add.text(10, 10, "Tu ", { color: "black", fontSize: "20px"});
        else text = this.add.text(10, 10, this.gameTeam.teams[this.index.indexTeam][indexPlayer].username + " ", { color: "black" , fontSize: "20px"});
        const right = text.getBounds().right;
        let containerHearts = this.add.container(offsetX, 0);
        let container;
        containerHearts.setScrollFactor(0);
        containerHearts.setDepth(200);
        containerHearts.add(text);
        for(let i = 0; i < Math.ceil(numHeart); i++){
            const heartLeft = this.add.circle(10, 10, 8, 0xff0000);
            const heartRight = this.add.circle(20, 10, 8, 0xff0000);
            const heartCenter = this.add.triangle(13, 9, 2, 12, 29, 12, 15, 28, 0xff0000);
            container = this.add.container(i * 26 + (i + 1) * 10 + right, 10, [heartLeft, heartRight, heartCenter]).setDepth(200);
            containerHearts.add(container);
        }
        text.y = container != null ? (container.y + 14 - text.height / 2) : 10;
        const playerContainer = this.playersContainer[this.index.indexTeam * this.gameTeam.teams[this.index.indexTeam].length + indexPlayer];
        playerContainer.containerHearts = containerHearts;
        if(numHeart < Math.ceil(numHeart)){
            const oldContHeart = playerContainer.containerHearts.list[Math.ceil(numHeart)];
            const heartLeft = this.add.circle(10, 10, 8, 0xff0000);
            const heartCenter = this.add.triangle(8, 9, 2, 12, 18, 12, 18, 28, 0xff0000);
            const halfHeartContainer = this.add.container(oldContHeart.x, 10, [heartLeft, heartCenter]).setDepth(200);
            oldContHeart.destroy();
            playerContainer.containerHearts.add(halfHeartContainer);
        }
        return containerHearts;
    }
    // Genera i cespugli
    generateBushes() {
        const bushes = this.posBushes;
        for (let i = 0; i < bushes.length; i++) {
            const graphics = this.add.graphics();
            graphics.fillStyle(0x013220,1);
            graphics.fillRoundedRect(bushes[i].left, bushes[i].top, 110, 110, 0).setDepth(100);
            graphics.fillRoundedRect(bushes[i].left, bushes[i].top - 50, 110, 110, 55).setDepth(100);
            graphics.fillRoundedRect(bushes[i].left - 50, bushes[i].top, 110, 110, 55).setDepth(100);
            graphics.fillRoundedRect(bushes[i].left + 50, bushes[i].top, 110, 110, 55).setDepth(100);
        }
    }
    // Aggiorna lo stato del player 
    updatePosition(object, newState, movePlayer = false){
        if((object.state == "verticalTop" || (object.precState == "verticalTop" && object.state == "")) && 
        newState != "verticalTop" && newState != ""){
            // Cambio l'arma e il personaggio di ordine
            const tmp = object.list[1];
            object.list[1] = object.list[0];
            object.list[0] = tmp;
            if(object.index.indexTeam == 0) object.list[0].setTexture("player_team1");
            else if(object.index.indexTeam == 1) object.list[0].setTexture("player_team2");
        }
        object.body.setVelocity(0, 0);
        // In base al nuovo stato imposto la velocita del personaggio
        if(newState == "orizzontalLeft"){
            if(movePlayer) object.body.setVelocityX(-this.speed);
            if((object.precState != newState && object.state == "") || (object.state != "" && object.state != newState)){
                object.directionX = -1;
                object.list[1].setTexture("weapon_left");
                object.list[1].setPosition(-36,60);
                object.body.setOffset(-36, 0);
                this.setRotateWeapon(object, object.rotateWeapon)
            }
        }
        else if(newState == "orizzontalRight"){
            if(movePlayer) object.body.setVelocityX(this.speed);
            if((object.precState != newState && object.state == "") || (object.state != "" && object.state != newState)){
                object.directionX = 1;
                object.list[1].setTexture("weapon_right");
                object.body.setOffset(0,0);
                object.list[1].setPosition(7,59);
                this.setRotateWeapon(object, object.rotateWeapon)
            }
        }
        else if(newState == "verticalTop"){
            if(movePlayer) object.body.setVelocityY(-this.speed);
            if((object.precState != newState && object.state == "") || (object.state != "" && object.state != newState)){
                object.directionY = -1;
                object.list[1].setTexture("weapon_up");
                object.list[1].setPosition(55,25);
                if(object.index.indexTeam == 0) object.list[0].setTexture("player_team1_up");
                else if(object.index.indexTeam == 1) object.list[0].setTexture("player_team2_up");   
                // Cambio l'ordine dell'arma e del personaggio             
                const tmp = object.list[0];
                object.list[0] = object.list[1];
                object.list[1] = tmp;
                this.setRotateWeapon(object, object.rotateWeapon);
            }
        }
        else if(newState == "verticalBottom"){
            if(movePlayer) object.body.setVelocityY(this.speed);
            if((object.precState != newState && object.state == "") || (object.state != "" && object.state != newState)){
                object.list[1].setTexture("weapon_down");
                object.list[1].setPosition(55,55);
                this.setRotateWeapon(object, object.rotateWeapon)
            }
        }
        if(object.state != newState){
            object.precState = object.state;
            object.state = newState;
        }
    }
}