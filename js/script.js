// Kiana Karimi

import { STRINGS } from "../lang/messages/en/user.js";

/**
 * Helper class for pause game execution for a specific time
 * Use async / await
 */
class Timer {
    static wait(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms) )
    }
}

/** Manages all user interface interactions.
 * Reads user input, displays messages, and creates/clears
 * visual containers, while keeping all game logic separate.
*/
class UserInterface {
    // Stores references to required DOM elements
    constructor({ playArea, messageEl, countLabel, countInput, goBtn }) {
        this.playArea = playArea;
        this.messageEl = messageEl;
        this.countLabel = countLabel;
        this.countInput = countInput;
        this.goBtn = goBtn;

        this.countLabel.textContent = STRINGS.LABEL_COUNT;
        this.goBtn.textContent = STRINGS.BTN_GO;
    }

    // Checks the users input, returns a number or null if invalid
    getCountValue() {
        const raw = this.countInput.value;
        if (raw === "" || raw === null) return null;
        const n = Number(raw);
        return Number.isFinite(n) ? n : null;
    }

    //Updates the message shown to the user
    showMessage(text) {
        this.messageEl.textContent = text;
    }

    //Removes all game elements from the play area
    clearPlayArea() {
        this.playArea.innerHTML = "";
    }

    // Creates a row container for the initial button layout
    createRowContainer() {
        const row = document.createElement("div");
        row.style.display = "flex";
        row.style.flexWrap = "wrap";
        row.style.gap = "10px";
        row.style.alignItems = "center";
        row.style.position = "relative";
        this.playArea.appendChild(row);
        return row;
    }
}

/** Validates the user input in form*/
class FormValidator {
    /**
     * Validates the number of buttons requested by the user
     * Returns an object so the caller can decide what to display
     */
    validateCount(n) {
        if (n === null) return { ok: false, message: STRINGS.ERROR_EMPTY };
        if (!Number.isInteger(n)) return { ok: false, message: STRINGS.ERROR_RANGE };
        if (n < 3 || n > 7) return { ok: false, message: STRINGS.ERROR_RANGE };
        return { ok: true, message: "" };
    }
}

/**
 * Represents a single memory game button
 * Encapsulates its DOM element, visual state, and basic behavior
 */
class MemoryButton {
    constructor({ orderNumber, color, parentEl }) {
        this.orderNumber = orderNumber;
        this.color = color;

        this.el = document.createElement("button");
        this.el.type = "button";
        this.el.className = "mem-btn";
        this.el.style.backgroundColor = this.color;

        // Starts in normal document flow; switches to absolute during scrambling
        this.el.style.position = "static";

        // Show order number initially
        this.showNumber();

        // Disabled until the memory test phase begins
        this.setClickable(false);

        parentEl.appendChild(this.el);
    }


    // Enables or disables user interaction
    setClickable(canClick) {
        this.el.disabled = !canClick;
    }

    
    // Displays the button’s original order number
    showNumber() {
        this.el.textContent = String(this.orderNumber);
    }

    // Hides the order number for the memory test
    hideNumber() {
        this.el.textContent = "";
    }

    // Attaches a click handler provided by the game engine
    onClick(handler) {
        this.el.onclick = handler;
    }

    // Allows free positioning within the play area
    enableAbsolutePositioning() {
        this.el.style.position = "absolute";
    }

    // Updates the button’s position using pixel values
    setPositionPx(topPx, leftPx) {
        this.el.style.top = `${topPx}px`;
        this.el.style.left = `${leftPx}px`;
    }

    // Reads the button’s rendered size for boundary calculations
    getSizePx() {
        const rect = this.el.getBoundingClientRect();
        return { w: rect.width, h: rect.height };
    }
}

// Controls the main game flow and state.
// Handles button creation, scrambling logic, and memory checking.
class GameEngine {

    // Initializes game state and keeps a reference to the UI layer
    constructor(ui) {
        this.ui = ui;
        this.buttons = [];
        this.expectedIndex = 0;
        this.isScrambling = false;
        this.rowContainer = null;
    }

    // Resets all game data and clears the UI for a new round
    resetGame() {
        this.buttons = [];
        this.expectedIndex = 0;
        this.isScrambling = false;
        this.ui.clearPlayArea();
        this.ui.showMessage("");
        this.rowContainer = null;
    }

    // Creates a new set of buttons in their original ordered layout
    startNewGame(n) {
        this.resetGame();

        // Initial horizontal layout
        this.rowContainer = this.ui.createRowContainer();

        // Create buttons with order numbers 1..n
        for (let i = 1; i <= n; i += 1) {
            const color = GameEngine.randomColor();
            const btn = new MemoryButton({
                orderNumber: i,
                color,
                parentEl: this.rowContainer,
            });
            this.buttons.push(btn);
        }
    }

    // Runs the timed scrambling phase before user interaction
    async runScramblePhase(n) {
        this.isScrambling = true;
        this.ui.showMessage(STRINGS.MSG_PLAYING);

        // Initial delay based on number of buttons
        await Timer.wait(n * 1000);

        // Move buttons into free-positioning mode inside the play area
        for (const btn of this.buttons) {
            this.ui.playArea.appendChild(btn.el);
            btn.enableAbsolutePositioning();
        }
        if (this.rowContainer) this.rowContainer.remove();

        // Scramble buttons n times with a fixed interval
        for (let t = 0; t < n; t += 1) {
            this.scrambleOnceInsideWindow();
            await Timer.wait(2000);
        }

        this.isScrambling = false;
    }

    // Randomly positions buttons while keeping them inside the window
    scrambleOnceInsideWindow() {
        const areaRect = this.ui.playArea.getBoundingClientRect();

        for (const btn of this.buttons) {
            const { w, h } = btn.getSizePx();

            const maxLeft = Math.max(0, areaRect.width - w);
            const maxTop = Math.max(0, areaRect.height - h);

            const left = GameEngine.randInt(0, Math.floor(maxLeft));
            const top = GameEngine.randInt(0, Math.floor(maxTop));

            btn.setPositionPx(top, left);
        }
    }

    // Enables the memory test phase after scrambling
    beginClickPhase() {
        this.expectedIndex = 0;
        this.ui.showMessage(STRINGS.MSG_CLICK);

        for (const btn of this.buttons) {
            btn.hideNumber();
            btn.setClickable(true);
            btn.onClick(() => this.handleButtonClick(btn));
        }
    }

    // Disables all buttons when the game ends
    endGameDisableClicks() {
        for (const btn of this.buttons) {
            btn.setClickable(false);
            btn.onClick(null);
        }
    }

    // Reveals the correct order on failure
    revealAllNumbers() {
        for (const btn of this.buttons) btn.showNumber();
    }

    // Checks user clicks against the expected order
    handleButtonClick(btn) {
        const expectedOrderNumber = this.expectedIndex + 1;

        if (btn.orderNumber === expectedOrderNumber) {
            btn.showNumber();
            btn.setClickable(false);
            this.expectedIndex += 1;

            if (this.expectedIndex === this.buttons.length) {
                this.ui.showMessage(STRINGS.MSG_EXCELLENT);
                this.endGameDisableClicks();
            }
            return;
        }

        this.ui.showMessage(STRINGS.MSG_WRONG);
        this.revealAllNumbers();
        this.endGameDisableClicks();
    }

    // Generates a random visible color for buttons
    static randomColor() {
        const r = GameEngine.randInt(30, 230);
        const g = GameEngine.randInt(30, 230);
        const b = GameEngine.randInt(30, 230);
        return `rgb(${r}, ${g}, ${b})`;
    }

    // Returns a random integer in an inclusive range
    static randInt(min, max) {
        return min + Math.floor(Math.random() * (max - min + 1));
    }
}

// Coordinates interaction between the UI, validation, and game logic.
// Acts as the entry point that responds to user actions.
class AppController {

    // Receives required components and wires the Go button event
    constructor(ui, validator, engine) {
        this.ui = ui;
        this.validator = validator;
        this.engine = engine;

        this.ui.goBtn.addEventListener("click", () => this.onGo());
    }

    // Handles starting a new game when the user clicks Go
    async onGo() {
        const n = this.ui.getCountValue();
        const result = this.validator.validateCount(n);

        // Stop early if input is invalid
        if (!result.ok) {
            this.engine.resetGame();
            this.ui.showMessage(result.message);
            return;
        }

        // Initialize game and run scramble phase
        this.engine.startNewGame(n);
        await this.engine.runScramblePhase(n);

        // Enable user interaction after scrambling
        this.engine.beginClickPhase();
    }
}

/* ---- bootstrapping ---- */
const ui = new UserInterface({
    playArea: document.getElementById("playArea"),
    messageEl: document.getElementById("message"),
    countLabel: document.getElementById("countLabel"),
    countInput: document.getElementById("countInput"),
    goBtn: document.getElementById("goBtn"),
});

const validator = new FormValidator();
const engine = new GameEngine(ui);
new AppController(ui, validator, engine);

