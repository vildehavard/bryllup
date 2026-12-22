
/* ========================================
   1. TILKOBLING TIL SUPABASE
   ======================================== */

const supabaseUrl = "https://cxqobweieykujztyvobz.supabase.co";

const supabaseKey = "sb_publishable_RGIhbcP0XcSkPUONHM4XnQ_FFQBVxEp";

const db = window.supabase.createClient(
    supabaseUrl,
    supabaseKey
);


/* ========================================
   2. GLOBALE VARIABLER
   ======================================== */

let guests = [];
let responses = [];
let pendingResponses = []; // Svar som krever manuell behandling
let guestSortAscending = true; // Etternavn A–Å som standard
let activeReviewId = null;
let reviewBusy = false;
let reviewNeedsRefresh = false; // Hindrer ny behandling dersom oppdatering feiler
let dataSessionVersion = 0; // Hindrer at gamle data vises etter utlogging

let currentDietaryFilter = "";
let pendingImport = [];
let notificationTimer;
let confirmCallback = null;


/* ========================================
   3. SVARALTERNATIVER
   ======================================== */

const statusLabels = {
    pending: "Ikke svart",
    both: "Begge dager",
    saturday: "Kun lørdag",
    declined: "Kommer ikke"
};


/* ========================================
   4. ALLERGIER OG MATHENSYN
   ======================================== */

const dietaryLabels = {
    gluten: "Gluten",
    melkeprotein: "Melkeprotein",
    laktose: "Laktose",
    egg: "Egg",
    notter: "Nøtter",
    peanotter: "Peanøtter",
    fisk: "Fisk",
    skalldyr: "Skalldyr",
    soya: "Soya",
    sesam: "Sesam",
    vegetar: "Vegetar",
    vegan: "Vegan"
};


/* ========================================
   5. HJELPEFUNKSJONER
   ======================================== */

// Henter HTML-elementer etter ID

const $ = id => document.getElementById(id);


// Normaliserer navn ved duplikatkontroll

function normalizeName(name) {

    return name.trim()
        .replace(/\s+/g, " ")
        .toLowerCase();

}


// Henter gjestens fulle navn og alle alternative navn

function getGuestNames(guest) {

    return [
        guest.full_name,
        ...(guest.name_aliases || [])
    ].filter(name => typeof name === "string");

}


// Leser alternative navn, ett per linje.
// Fjerner tomme linjer, gjentakelser og det fulle navnet.

function parseGuestAliases(value, fullName) {

    const seen = new Set([normalizeName(fullName)]);
    const aliases = [];

    for (const line of value.split(/\r?\n/)) {

        const alias = line.trim().replace(/\s+/g, " ");
        const normalized = normalizeName(alias);

        if (!normalized || seen.has(normalized)) continue;

        seen.add(normalized);
        aliases.push(alias);

    }

    return aliases;

}


// Kontrollerer om gjesten kommer fredag

function attendsFriday(guest) {

    return guest.status === "both";

}


// Kontrollerer om gjesten kommer lørdag

function attendsSaturday(guest) {

    return guest.status === "both" ||
           guest.status === "saturday";

}


// Kontrollerer om gjesten har mathensyn

function hasDietary(guest) {

    return attendsSaturday(guest) && (
        (guest.dietary_options || []).length > 0 ||
        Boolean(guest.dietary_requirements?.trim())
    );

}


// Formaterer dato til norsk format

function formatDate(date) {

    if (!date) return "–";

    return new Date(date).toLocaleDateString(
        "nb-NO",
        {
            day: "2-digit",
            month: "2-digit",
            year: "numeric"
        }
    );

}


// Oppretter HTML-elementer med sikker tekst

function createElement(tag, className, text) {

    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined && text !== null) {
        element.textContent = text;
    }

    return element;

}


/* ========================================
   6. LASTEINDIKATOR OG VARSLER
   ======================================== */

function setLoading(loading) {

    $("loading-overlay").hidden = !loading;

}


function notify(message, type = "success") {

    const notification = $("notification");

    clearTimeout(notificationTimer);

    notification.textContent = message;
    notification.className = `notification ${type}`;
    notification.hidden = false;

    notificationTimer = setTimeout(() => {

        notification.hidden = true;

    }, 4500);

}


/* ========================================
   7. INNLOGGING OG TILGANGSKONTROLL
   ======================================== */

// Viser innloggingssiden

function showLogin() {

    $("dashboard").hidden = true;
    $("login-section").hidden = false;

    // Fjerner gjestedata ved utlogging

    guests = [];
    responses = [];
    pendingResponses = [];
    dataSessionVersion++;
    activeReviewId = null;
    reviewNeedsRefresh = false;
    $("pending-list").replaceChildren();
    $("pending-count").hidden = true;
    $("pending-result-count").textContent = "";
    $("review-guest").replaceChildren();
    $("review-summary").replaceChildren();
    $("review-current-answer").replaceChildren();
    $("review-new-name").value = "";

    $("guest-table-body").replaceChildren();
    $("dietary-table-body").replaceChildren();
    $("dietary-statistics-body").replaceChildren();
    $("messages-list").replaceChildren();

    document.querySelectorAll("dialog[open]")
        .forEach(dialog => dialog.close());

}


// Viser dashboardet

function showDashboard() {

    $("login-section").hidden = true;
    $("dashboard").hidden = false;

}


// Kontrollerer administratortilgang i databasen

async function checkAdmin() {

    const { data, error } = await db.rpc("is_admin");

    if (error) throw error;

    return data === true;

}


// Behandler innlogging

$("login-form").addEventListener("submit", async event => {

    event.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;

    $("login-error").hidden = true;
    $("login-button").disabled = true;
    $("login-button").textContent = "Logger inn...";

    try {

        const { error } = await db.auth.signInWithPassword({
            email,
            password
        });

        if (error) {

            throw new Error(
                "Feil e-postadresse eller passord."
            );

        }

        // Kontrollerer at brukeren er administrator

        if (!(await checkAdmin())) {

            await db.auth.signOut();

            throw new Error(
                "Du har ikke administratortilgang."
            );

        }

        $("password").value = "";

        await initializeDashboard();

    } catch (error) {

        await db.auth.signOut();

        showLogin();

        $("login-error").textContent =
            error.message || "Kunne ikke logge inn.";

        $("login-error").hidden = false;

    } finally {

        $("login-button").disabled = false;
        $("login-button").textContent = "Logg inn";

    }

});


// Behandler utlogging

$("logout-button").addEventListener("click", async () => {

    setLoading(true);

    try {

        const { error } = await db.auth.signOut();

        if (error) throw error;

        showLogin();

    } catch (error) {

        notify("Kunne ikke logge ut. Prøv igjen.", "error");

    } finally {

        setLoading(false);

    }

});


/* ========================================
   8. KONTROLLER EKSISTERENDE INNLOGGING
   ======================================== */

async function initialize() {

    setLoading(true);

    try {

        const { data, error } = await db.auth.getSession();

        if (error) throw error;

        if (!data.session) {

            showLogin();
            return;

        }

        if (!(await checkAdmin())) {

            await db.auth.signOut();

            showLogin();
            return;

        }

        await initializeDashboard();

    } catch (error) {

        showLogin();

        notify(
            "Kunne ikke kontrollere innloggingen.",
            "error"
        );

    } finally {

        setLoading(false);

    }

}


// Skjuler dashboardet dersom sesjonen avsluttes

db.auth.onAuthStateChange((event) => {

    if (event === "SIGNED_OUT") {

        showLogin();

    }

});


/* ========================================
   9. HENT DATA FRA SUPABASE
   ======================================== */

async function loadData() {

    const sessionVersion = dataSessionVersion;

    const [guestResult, responseResult, pendingResult] =
        await Promise.all([

            db.from("guests")
                .select("*")
                .order("full_name", {
                    ascending: true
                }),

            db.from("responses")
                .select("*")
                .order("submitted_at", {
                    ascending: false
                }),

            db.from("pending_responses")
                .select("*")
                .order("created_at", {
                    ascending: false
                })

        ]);

    // Ignorer forespørsler som ble startet før utlogging.
    if (sessionVersion !== dataSessionVersion) {
        throw new Error("Sesjonen er avsluttet.");
    }

    if (guestResult.error) {
        throw guestResult.error;
    }

    if (responseResult.error) {
        throw responseResult.error;
    }

    if (pendingResult.error) {
        throw pendingResult.error;
    }

    guests = guestResult.data || [];
    responses = responseResult.data || [];
    pendingResponses = pendingResult.data || [];
    reviewNeedsRefresh = false;

    renderDashboard();

}


/* ========================================
   10. OPPDATER HELE DASHBOARDET
   ======================================== */

function renderDashboard() {

    renderStatistics();
    renderGuestTable();
    renderDietaryStatistics();
    renderDietaryTable();
    renderMessages();
    renderPendingResponses();

}


// Oppdateringsknappen

$("refresh-button").addEventListener("click", async () => {

    setLoading(true);

    try {

        await loadData();

        notify("Oversikten er oppdatert.");

    } catch (error) {

        console.error(error);

        notify(
            "Kunne ikke oppdatere oversikten.",
            "error"
        );

    } finally {

        setLoading(false);

    }

});


/* ========================================
   11. STATISTIKK OG SVARPROSENT
   ======================================== */

function renderStatistics() {

    // Totalt antall inviterte

    const total = guests.length;


    // Antall gjester fredag

    const friday = guests.filter(
        attendsFriday
    ).length;


    // Antall gjester lørdag

    const saturday = guests.filter(
        attendsSaturday
    ).length;


    // Antall som ikke kommer

    const declined = guests.filter(
        guest => guest.status === "declined"
    ).length;


    // Antall som ikke har svart

    const pending = guests.filter(
        guest => guest.status === "pending"
    ).length;


    // Antall gjester med mathensyn

    const dietary = guests.filter(
        hasDietary
    ).length;


    // Antall registrerte svar

    const responded = total - pending;


    // Beregner svarprosent

    const percentage = total > 0
        ? Math.round((responded / total) * 100)
        : 0;


    // Oppdaterer statistikkortene

    $("count-total").textContent = total;

    $("count-friday").textContent = friday;

    $("count-saturday").textContent = saturday;

    $("count-declined").textContent = declined;

    $("count-pending").textContent = pending;

    $("count-dietary").textContent = dietary;


    // Oppdaterer svarprosenten

    $("response-percentage").textContent =
        `${percentage} %`;

    $("response-progress").max = 100;

    $("response-progress").value = percentage;

    $("response-count").textContent =
        `${responded} av ${total} inviterte har svart.`;

}


/* ========================================
   12. BYTTE MELLOM FANER
   ======================================== */

document.querySelectorAll(".tab-button")
    .forEach(button => {

        button.addEventListener("click", () => {

            const selectedTab = button.dataset.tab;

            // Fjerner aktiv markering fra alle faner

            document.querySelectorAll(".tab-button")
                .forEach(tab => {

                    tab.classList.remove("active");

                });


            // Skjuler innholdet i alle faner

            document.querySelectorAll(".tab-content")
                .forEach(content => {

                    content.hidden = true;

                });


            // Aktiverer valgt fane

            button.classList.add("active");

            $(`${selectedTab}-tab`).hidden = false;

        });

    });


/* ========================================
   13. SØK OG FILTRERING
   ======================================== */

function getFilteredGuests() {

    const search = normalizeName(
        $("guest-search").value
    );

    const filter = $("status-filter").value;


    return guests.filter(guest => {

        // Søker etter fullt navn og alternative navn

        const matchesSearch = getGuestNames(guest).some(name =>
            normalizeName(name).includes(search)
        );

        if (!matchesSearch) return false;


        // Filtrerer etter valgt status

        switch (filter) {

            case "all":
                return true;

            case "both":
                return guest.status === "both";

            case "saturday":
                return guest.status === "saturday";

            case "friday-attending":
                return attendsFriday(guest);

            case "saturday-attending":
                return attendsSaturday(guest);

            case "declined":
                return guest.status === "declined";

            case "pending":
                return guest.status === "pending";

            case "dietary":
                return hasDietary(guest);

            default:
                return true;

        }

    });

}


// Oppdaterer tabellen når man søker

$("guest-search").addEventListener(
    "input",
    renderGuestTable
);


// Oppdaterer tabellen når filteret endres

$("status-filter").addEventListener(
    "change",
    renderGuestTable
);


/* ========================================
   14. STATUSMARKERINGER
   ======================================== */

function createStatusBadge(status) {

    return createElement(

        "span",

        `status-badge status-${status}`,

        statusLabels[status] || "Ukjent"

    );

}


// Viser om gjesten kommer den aktuelle dagen

function createAttendanceIndicator(guest, day) {

    if (guest.status === "pending") {

        const indicator = createElement(
            "span",
            "attendance-pending",
            "?"
        );

        indicator.title = "Ikke svart";
        indicator.setAttribute(
            "aria-label",
            "Ikke svart"
        );

        return indicator;

    }


    const attending = day === "friday"
        ? attendsFriday(guest)
        : attendsSaturday(guest);


    const indicator = createElement(

        "span",

        attending
            ? "attendance-yes"
            : "attendance-no",

        attending ? "✓" : "–"

    );

    indicator.title = attending
        ? "Kommer"
        : "Kommer ikke";

    indicator.setAttribute(
        "aria-label",
        indicator.title
    );

    return indicator;

}


/* ========================================
   15. VISNING AV MATHENSYN
   ======================================== */

function createDietaryContent(guest) {

    const container = document.createElement("div");


    // Viser ikke mathensyn for gjester som ikke kommer

    if (!hasDietary(guest)) {

        container.textContent = "–";

        return container;

    }


    // Avkryssede allergier og mathensyn

    const options = guest.dietary_options || [];

    if (options.length > 0) {

        const tags = createElement(
            "div",
            "dietary-tags"
        );

        options.forEach(option => {

            const tag = createElement(

                "span",

                "dietary-tag",

                dietaryLabels[option] || option

            );

            tags.appendChild(tag);

        });

        container.appendChild(tags);

    }


    // Utdypende informasjon

    if (guest.dietary_requirements?.trim()) {

        const details = createElement(

            "span",

            "dietary-details",

            guest.dietary_requirements

        );

        container.appendChild(details);

    }

    return container;

}


/* ========================================
   16. GJESTETABELL
   ======================================== */

function renderGuestTable() {

    const tableBody = $("guest-table-body");

    // Sorterer bare visningen, ikke rekkefølgen i databasen.
    const direction = guestSortAscending ? 1 : -1;
    const filteredGuests = getFilteredGuests().sort(
        (a, b) => direction * compareGuestNames(a, b)
    );

    $("guest-sort-direction").textContent = guestSortAscending ? "A–Å" : "Å–A";
    $("guest-name-heading").setAttribute(
        "aria-sort", guestSortAscending ? "ascending" : "descending"
    );

    tableBody.replaceChildren();


    // Viser antall gjester som matcher filteret

    $("visible-guest-count").textContent =
        `Viser ${filteredGuests.length} av ${guests.length} gjester`;


    // Dersom ingen gjester matcher

    if (filteredGuests.length === 0) {

        const row = document.createElement("tr");

        const cell = createElement(
            "td",
            "empty-state",
            "Ingen gjester funnet."
        );

        cell.colSpan = 7;

        row.appendChild(cell);

        tableBody.appendChild(row);

        return;

    }


    // Oppretter én rad per gjest

    filteredGuests.forEach(guest => {

        const row = document.createElement("tr");


        // KOLONNE 1: NAVN

        const nameCell = createElement(

            "td",

            "guest-name-cell",

            guest.full_name

        );


        // KOLONNE 2: STATUS

        const statusCell = document.createElement("td");

        statusCell.appendChild(
            createStatusBadge(guest.status)
        );


        // KOLONNE 3: FREDAG

        const fridayCell = document.createElement("td");

        fridayCell.appendChild(
            createAttendanceIndicator(guest, "friday")
        );


        // KOLONNE 4: LØRDAG

        const saturdayCell = document.createElement("td");

        saturdayCell.appendChild(
            createAttendanceIndicator(guest, "saturday")
        );


        // KOLONNE 5: MATHENSYN

        const dietaryCell = document.createElement("td");

        dietaryCell.appendChild(
            createDietaryContent(guest)
        );


        // KOLONNE 6: SVARDATO

        const dateCell = createElement(

            "td",

            "",

            formatDate(guest.responded_at)

        );


        // KOLONNE 7: HANDLINGER

        const actionsCell = document.createElement("td");

        actionsCell.appendChild(
            createGuestActions(guest)
        );


        // Legger alle kolonnene inn i raden

        row.append(

            nameCell,
            statusCell,
            fridayCell,
            saturdayCell,
            dietaryCell,
            dateCell,
            actionsCell

        );

        tableBody.appendChild(row);

    });

}


/* ========================================
   17. HANDLINGSKNAPPER FOR GJESTER
   ======================================== */

function createGuestActions(guest) {

    const container = createElement(
        "div",
        "row-actions"
    );


    // REDIGER GJEST

    const editButton = createElement(

        "button",

        "action-button",

        "Rediger"

    );

    editButton.type = "button";

    editButton.addEventListener("click", () => {

        openGuestDialog(guest);

    });

    container.appendChild(editButton);


    // NULLSTILL RSVP-SVAR

    if (guest.status !== "pending") {

        const resetButton = createElement(

            "button",

            "action-button",

            "Nullstill"

        );

        resetButton.type = "button";

        resetButton.addEventListener("click", () => {

            resetGuestResponse(guest);

        });

        container.appendChild(resetButton);

    }


    // SLETT GJEST

    const deleteButton = createElement(

        "button",

        "action-button delete",

        "Slett"

    );

    deleteButton.type = "button";

    deleteButton.addEventListener("click", () => {

        deleteGuest(guest);

    });

    container.appendChild(deleteButton);


    return container;

}



/* ========================================
   18. ALLERGISTATISTIKK
   ======================================== */

// Kontrollerer om gjesten har et bestemt mathensyn

function matchesDietaryCategory(guest, category) {

    if (!hasDietary(guest)) return false;

    // Kategorien "Annet" gjelder fritekstfeltet

    if (category === "other") {

        return Boolean(
            guest.dietary_requirements?.trim()
        );

    }

    return (guest.dietary_options || [])
        .includes(category);

}


// Beregner antall gjester per mathensyn

function getDietaryStatistics() {

    const categories = {

        ...dietaryLabels,

        other: "Annet"

    };

    return Object.entries(categories).map(
        ([category, label]) => {

            const matchingGuests = guests.filter(
                guest => matchesDietaryCategory(
                    guest,
                    category
                )
            );

            return {

                category: category,

                label: label,

                friday: matchingGuests.filter(
                    attendsFriday
                ).length,

                saturday: matchingGuests.filter(
                    attendsSaturday
                ).length,

                total: matchingGuests.length

            };

        }
    );

}


// Viser statistikken i tabellen

function renderDietaryStatistics() {

    const tableBody = $("dietary-statistics-body");

    tableBody.replaceChildren();

    const statistics = getDietaryStatistics();

    statistics.forEach(item => {

        const row = document.createElement("tr");


        // Markerer valgt mathensyn

        if (currentDietaryFilter === item.category) {

            row.classList.add("selected");

        }


        // KOLONNE 1: MATHENSYN

        const categoryCell = document.createElement("td");

        const categoryButton = createElement(

            "button",

            "dietary-category-button",

            item.label

        );

        categoryButton.type = "button";

        categoryButton.setAttribute(
            "aria-pressed",
            String(currentDietaryFilter === item.category)
        );

        categoryCell.appendChild(categoryButton);


        // KOLONNE 2: FREDAG

        const fridayCell = createElement(

            "td",

            item.friday === 0 ? "zero-count" : "",

            item.friday

        );


        // KOLONNE 3: LØRDAG

        const saturdayCell = createElement(

            "td",

            item.saturday === 0 ? "zero-count" : "",

            item.saturday

        );


        // KOLONNE 4: TOTALT

        const totalCell = createElement(

            "td",

            item.total === 0 ? "zero-count" : "",

            item.total

        );


        // Filtrerer gjestelisten ved klikk

        row.addEventListener("click", () => {

            currentDietaryFilter =
                currentDietaryFilter === item.category
                    ? ""
                    : item.category;

            renderDietaryStatistics();
            renderDietaryTable();

        });


        row.append(

            categoryCell,
            fridayCell,
            saturdayCell,
            totalCell

        );

        tableBody.appendChild(row);

    });

}


/* ========================================
   19. GJESTER MED MATHENSYN
   ======================================== */

// Henter gjester som matcher valgt mathensyn

function getFilteredDietaryGuests() {

    return guests.filter(guest => {

        if (!hasDietary(guest)) return false;

        if (!currentDietaryFilter) return true;

        return matchesDietaryCategory(
            guest,
            currentDietaryFilter
        );

    });

}


// Oppdaterer gjestetabellen under statistikken

function renderDietaryTable() {

    const tableBody = $("dietary-table-body");

    const filteredGuests = getFilteredDietaryGuests();

    tableBody.replaceChildren();


    // Oppdaterer overskriften

    const categoryLabel =
        currentDietaryFilter === "other"
            ? "Annet"
            : dietaryLabels[currentDietaryFilter];


    $("dietary-list-title").textContent =
        currentDietaryFilter
            ? `${categoryLabel} (${filteredGuests.length})`
            : `Gjester med mathensyn (${filteredGuests.length})`;


    // Viser knapp for å fjerne filter

    $("clear-dietary-filter").hidden =
        !currentDietaryFilter;


    // Dersom ingen gjester matcher

    if (filteredGuests.length === 0) {

        const row = document.createElement("tr");

        const cell = createElement(

            "td",

            "empty-state",

            "Ingen gjester med dette mathensynet."

        );

        cell.colSpan = 4;

        row.appendChild(cell);

        tableBody.appendChild(row);

        return;

    }


    // Oppretter én rad per gjest

    filteredGuests.forEach(guest => {

        const row = document.createElement("tr");


        // KOLONNE 1: NAVN

        const nameCell = createElement(

            "td",

            "guest-name-cell",

            guest.full_name

        );


        // KOLONNE 2: FREDAG

        const fridayCell = document.createElement("td");

        fridayCell.appendChild(
            createAttendanceIndicator(guest, "friday")
        );


        // KOLONNE 3: LØRDAG

        const saturdayCell = document.createElement("td");

        saturdayCell.appendChild(
            createAttendanceIndicator(guest, "saturday")
        );


        // KOLONNE 4: MATHENSYN

        const dietaryCell = document.createElement("td");

        dietaryCell.appendChild(
            createDietaryContent(guest)
        );


        row.append(

            nameCell,
            fridayCell,
            saturdayCell,
            dietaryCell

        );

        tableBody.appendChild(row);

    });

}


// Fjerner valgt allergifilter

$("clear-dietary-filter").addEventListener("click", () => {

    currentDietaryFilter = "";

    renderDietaryStatistics();
    renderDietaryTable();

});


/* ========================================
   20. MELDINGER TIL BRUDEPARET
   ======================================== */

function renderMessages() {

    const container = $("messages-list");

    container.replaceChildren();


    // Henter kun svar som inneholder en melding

    const messages = responses.filter(
        response => response.message?.trim()
    );


    // Dersom ingen meldinger er registrert

    if (messages.length === 0) {

        const empty = createElement(

            "p",

            "empty-state",

            "Ingen meldinger til brudeparet ennå."

        );

        container.appendChild(empty);

        return;

    }


    // Oppretter ett kort per innsendte melding

    messages.forEach(response => {

        // Finner gjester som er knyttet til svaret

        const relatedGuests = guests.filter(
            guest => guest.response_id === response.id
        );


        // Setter sammen navnene

        const senderNames = (response.sender_names || [])
    .join(", ");


        // MELDINGSKORT

        const card = createElement(
            "article",
            "message-card"
        );


        // OVERSKRIFT

        const header = createElement(
            "div",
            "message-header"
        );


        // AVSENDERE

        const sender = createElement(

            "span",

            "message-sender",

            senderNames || "Tidligere registrert svar"

        );


        // DATO

        const date = createElement(

            "span",

            "message-date",

            formatDate(response.submitted_at)

        );


        // MELDINGSTEKST

        const message = createElement(

            "p",

            "message-text",

            response.message

        );


        // Setter sammen meldingskortet

        header.append(sender, date);

        card.append(header, message);

        // Meldinger beholdes, men svar med uavklart eller avvist avsender merkes.
        const flagged = pendingResponses.filter(item => item.response_id === response.id);
        if (flagged.some(item => item.review_status === "pending")) {
            card.appendChild(createElement("p", "message-review-note", "Inneholder svar til behandling"));
        }
        if (flagged.some(item => item.review_status === "rejected")) {
            card.appendChild(createElement("p", "message-review-note", "Inneholder avvist svar"));
        }

        container.appendChild(card);

    });

}


/* ========================================
   21. DIALOGBOKSER
   ======================================== */

// Lukker dialogbokser med avbryt- eller lukkeknappen

document.querySelectorAll("[data-close]")
    .forEach(button => {

        button.addEventListener("click", event => {

            event.preventDefault();

            button.closest("dialog")?.close();

        });

    });


// Åpner en bekreftelsesdialog

function openConfirmDialog(
    title,
    message,
    buttonText,
    callback
) {

    $("confirm-title").textContent = title;

    $("confirm-message").textContent = message;

    $("confirm-action").textContent = buttonText;

    confirmCallback = callback;

    $("confirm-dialog").showModal();

}


// Utfører handlingen når administrator bekrefter

$("confirm-action").addEventListener("click", async event => {

    event.preventDefault();

    if (!confirmCallback) return;

    const callback = confirmCallback;

    confirmCallback = null;

    $("confirm-dialog").close();

    setLoading(true);

    try {

        await callback();

        await loadData();

    } catch (error) {

        console.error(error);

        notify(
            "Handlingen kunne ikke fullføres.",
            "error"
        );

    } finally {

        setLoading(false);

    }

});


// Fjerner handlingen dersom dialogen lukkes

$("confirm-dialog").addEventListener("close", () => {

    confirmCallback = null;

});


/* ========================================
   22. AVKRYSNINGSBOKSER FOR MATHENSYN
   ======================================== */

// Oppretter avkrysningsboksene i gjestedialogen

function renderEditDietaryOptions(selected = []) {

    const container = $("edit-dietary-options");

    container.replaceChildren();

    Object.entries(dietaryLabels).forEach(
        ([value, label]) => {

            const wrapper = createElement(

                "label",

                "checkbox-option"

            );

            const checkbox = document.createElement("input");

            checkbox.type = "checkbox";

            checkbox.value = value;

            checkbox.checked = selected.includes(value);

            const text = createElement(

                "span",

                "",

                label

            );

            wrapper.append(checkbox, text);

            container.appendChild(wrapper);

        }
    );

}


// Henter valgte mathensyn fra gjestedialogen

function getEditDietaryOptions() {

    return Array.from(

        $("edit-dietary-options")
            .querySelectorAll('input:checked')

    ).map(checkbox => checkbox.value);

}


// Viser mathensyn kun dersom gjesten kommer

function updateEditDietaryVisibility() {

    const status = $("edit-guest-status").value;

    const attending = status === "both" ||
                      status === "saturday";

    document.querySelector(
        ".edit-dietary-fieldset"
    ).hidden = !attending;

    document.querySelector(
        'label[for="edit-guest-dietary"]'
    ).hidden = !attending;

    $("edit-guest-dietary").hidden = !attending;

}


$("edit-guest-status").addEventListener(
    "change",
    updateEditDietaryVisibility
);


/* ========================================
   23. ÅPNE GJESTEDIALOG
   ======================================== */

function openGuestDialog(guest = null) {

    // Nullstiller tidligere innhold

    $("guest-form").reset();

    $("guest-form-error").hidden = true;


    // REDIGER EKSISTERENDE GJEST

    if (guest) {

        $("guest-dialog-title").textContent =
            "Rediger gjest";

        $("edit-guest-id").value = guest.id;

        $("edit-guest-name").value = guest.full_name;

        $("edit-guest-aliases").value =
            (guest.name_aliases || []).join("\n");

        $("edit-guest-status").value = guest.status;

        $("edit-guest-dietary").value =
            guest.dietary_requirements || "";

        renderEditDietaryOptions(
            guest.dietary_options || []
        );

    }


    // LEGG TIL NY GJEST

    else {

        $("guest-dialog-title").textContent =
            "Legg til gjest";

        $("edit-guest-id").value = "";

        $("edit-guest-status").value = "pending";

        renderEditDietaryOptions();

    }


    updateEditDietaryVisibility();

    $("guest-dialog").showModal();

    $("edit-guest-name").focus();

}


// Åpner dialogen for en ny gjest

$("add-guest-button").addEventListener("click", () => {

    openGuestDialog();

});


/* ========================================
   24. LAGRE GJEST
   ======================================== */

$("guest-form").addEventListener("submit", async event => {

    event.preventDefault();

    $("guest-form-error").hidden = true;


    // Henter informasjon fra skjemaet

    const id = $("edit-guest-id").value;

    const name = $("edit-guest-name").value
        .trim()
        .replace(/\s+/g, " ");

    const status = $("edit-guest-status").value;

    const attending = status === "both" ||
                      status === "saturday";

    const dietaryOptions = attending
        ? getEditDietaryOptions()
        : [];

    const dietaryDetails = attending
        ? $("edit-guest-dietary").value.trim()
        : "";


    // VALIDERING AV NAVN

    if (!name) {

        $("guest-form-error").textContent =
            "Du må skrive inn gjestens navn.";

        $("guest-form-error").hidden = false;

        return;

    }


    // Henter alternative navn og kontrollerer navnekollisjoner

    const aliases = parseGuestAliases(
        $("edit-guest-aliases").value,
        name
    );

    if (aliases.some(alias => alias.length > 150)) {

        $("guest-form-error").textContent =
            "Et alternativt navn kan maksimalt ha 150 tegn.";

        $("guest-form-error").hidden = false;

        return;

    }

    const candidateNames = [name, ...aliases];

    const conflictingName = candidateNames.find(candidate =>

        guests.some(guest =>

            guest.id !== id &&

            getGuestNames(guest).some(existingName =>
                normalizeName(existingName) === normalizeName(candidate)
            )

        )

    );

    if (conflictingName) {

        $("guest-form-error").textContent =
            `Navnet «${conflictingName}» er allerede knyttet til en annen gjest.`;

        $("guest-form-error").hidden = false;

        return;

    }


    // Henter eksisterende gjest ved redigering

    const existingGuest = guests.find(
        guest => guest.id === id
    );


    // Oppretter objektet som lagres i databasen

    const guestData = {

        full_name: name,

        name_aliases: aliases,

        status: status,

        dietary_options: dietaryOptions,

        dietary_requirements:
            dietaryDetails || null

    };


    // HÅNDTERER SVARDATO

    if (status === "pending") {

        guestData.responded_at = null;

        guestData.response_id = null;

    } else {

        guestData.responded_at =
            existingGuest?.responded_at ||
            new Date().toISOString();

    }


    setLoading(true);

    try {

        let result;


        // OPPDATERER EKSISTERENDE GJEST

        if (id) {

            result = await db

                .from("guests")

                .update(guestData)

                .eq("id", id)

                .select("id")

                .single();

        }


        // OPPRETTER NY GJEST

        else {

            result = await db

                .from("guests")

                .insert(guestData)

                .select("id")

                .single();

        }


        if (result.error) {

            throw result.error;

        }


        $("guest-dialog").close();

        await loadData();

        notify(

            id
                ? "Gjesten er oppdatert."
                : "Gjesten er lagt til."

        );

    } catch (error) {

        console.error(error);

        const message =
            error.code === "23505"
                ? "Det finnes allerede en gjest med dette navnet."
                : "Kunne ikke lagre gjesten.";

        if ($("guest-dialog").open) {

            $("guest-form-error").textContent = message;

            $("guest-form-error").hidden = false;

        } else {

            notify(
                "Gjesten kan være lagret, men oversikten kunne ikke oppdateres.",
                "error"
            );

        }

    } finally {

        setLoading(false);

    }

});


/* ========================================
   25. NULLSTILL RSVP-SVAR
   ======================================== */

function resetGuestResponse(guest) {

    openConfirmDialog(

        "Nullstill svar",

        `Vil du nullstille svaret til ${guest.full_name}?\n\n` +

        "Gjesten vil få status «Ikke svart» og kan sende inn et nytt RSVP-svar.",

        "Nullstill svar",

        async () => {

            const { error } = await db

                .from("guests")

                .update({

                    status: "pending",

                    dietary_options: [],

                    dietary_requirements: null,

                    response_id: null,

                    responded_at: null

                })

                .eq("id", guest.id)

                .select("id")

                .single();


            if (error) throw error;

            notify(
                `Svaret til ${guest.full_name} er nullstilt.`
            );

        }

    );

}


/* ========================================
   26. SLETT GJEST
   ======================================== */

function deleteGuest(guest) {

    openConfirmDialog(

        "Slett gjest",

        `Er du sikker på at du vil slette ${guest.full_name} fra gjestelisten?\n\n` +

        "Gjesten og det registrerte RSVP-svaret fjernes fra gjesteoversikten. Handlingen kan ikke angres.",

        "Slett gjest",

        async () => {

            const { error } = await db

                .from("guests")

                .delete()

                .eq("id", guest.id)

                .select("id")

                .single();


            if (error) throw error;

            notify(
                `${guest.full_name} er slettet.`
            );

        }

    );

}



/* ========================================
   27. IMPORT AV GJESTELISTE
   ======================================== */

// Åpner filvelgeren

$("import-button").addEventListener("click", () => {

    $("import-file").click();

});


// Leser valgt Excel- eller CSV-fil

$("import-file").addEventListener("change", async event => {

    const file = event.target.files[0];

    if (!file) return;

    pendingImport = [];

    $("import-error").hidden = true;

    $("import-preview").replaceChildren();

    $("confirm-import-button").disabled = true;

    $("import-description").textContent =
        `Valgt fil: ${file.name}`;

    $("import-dialog").showModal();

    try {

        // Leser filen

        const buffer = await file.arrayBuffer();

        const workbook = XLSX.read(buffer, {
            type: "array"
        });


        // Henter første regneark

        const worksheet =
            workbook.Sheets[workbook.SheetNames[0]];


        // Konverterer regnearket til rader

        const rows = XLSX.utils.sheet_to_json(
            worksheet,
            {
                header: 1,
                defval: "",
                blankrows: false
            }
        );


        if (rows.length === 0) {

            throw new Error("Filen er tom.");

        }


        // Identifiserer kolonneoverskriftene

        const headers = rows[0].map(value =>
            normalizeName(String(value))
        );

        const nameColumn = headers.findIndex(
            header => [

                "navn",
                "fullt navn",
                "full name",
                "name"

            ].includes(header)
        );

        const firstNameColumn = headers.findIndex(
            header => [

                "fornavn",
                "first name"

            ].includes(header)
        );

        const lastNameColumn = headers.findIndex(
            header => [

                "etternavn",
                "last name"

            ].includes(header)
        );


        // Kontrollerer at filen har riktige kolonner

        const hasSeparateNames =
            firstNameColumn !== -1 &&
            lastNameColumn !== -1;

        if (nameColumn === -1 && !hasSeparateNames) {

            throw new Error(

                "Filen må inneholde en kolonne med " +

                "overskriften «Navn» eller «Fullt navn», " +

                "eventuelt separate kolonner for " +

                "«Fornavn» og «Etternavn»."

            );

        }


        // Registrerer eksisterende fulle og alternative navn

        const knownNames = new Set(

            guests.flatMap(guest =>
                getGuestNames(guest).map(normalizeName)
            )

        );

        let duplicateCount = 0;

        let invalidCount = 0;


        // Behandler alle rader etter overskriften

        rows.slice(1).forEach(row => {

            let name;


            // Henter fullt navn

            if (nameColumn !== -1) {

                name = String(
                    row[nameColumn] ?? ""
                );

            } else {

                name = [

                    row[firstNameColumn] ?? "",

                    row[lastNameColumn] ?? ""

                ].join(" ");

            }

            name = name.trim()
                .replace(/\s+/g, " ");


            // Hopper over tomme navn

            if (!name) {

                invalidCount++;

                return;

            }


            // Kontrollerer duplikater

            const normalized = normalizeName(name);

            if (knownNames.has(normalized)) {

                duplicateCount++;

                appendImportPreview(

                    name,

                    "Duplikat – hoppes over",

                    "import-duplicate"

                );

                return;

            }


            // Registrerer navnet for import

            knownNames.add(normalized);

            pendingImport.push({

                full_name: name,

                status: "pending"

            });

            appendImportPreview(

                name,

                "Klar for import",

                "import-valid"

            );

        });


        // Viser resultatet av forhåndsvisningen

        $("import-description").textContent =

            `${pendingImport.length} nye gjester · ` +

            `${duplicateCount} duplikater · ` +

            `${invalidCount} tomme navn`;


        // Aktiverer importknappen

        $("confirm-import-button").disabled =
            pendingImport.length === 0;


    } catch (error) {

        pendingImport = [];

        $("confirm-import-button").disabled = true;

        $("import-error").textContent =
            error.message || "Kunne ikke lese filen.";

        $("import-error").hidden = false;

    } finally {

        // Gjør det mulig å velge samme fil igjen

        event.target.value = "";

    }

});


// Oppretter en rad i forhåndsvisningen

function appendImportPreview(name, status, className) {

    const row = createElement(

        "div",

        `import-preview-row ${className}`

    );

    row.textContent = `${name} – ${status}`;

    $("import-preview").appendChild(row);

}


/* ========================================
   28. BEKREFT IMPORT
   ======================================== */

$("confirm-import-button").addEventListener(
    "click",
    async event => {

        event.preventDefault();

        if (pendingImport.length === 0) return;

        const importButton = $("confirm-import-button");

        importButton.disabled = true;

        $("import-error").hidden = true;

        const importCount = pendingImport.length;

        setLoading(true);

        try {

            // Lagrer alle nye gjester

            const { error } = await db

                .from("guests")

                .insert(pendingImport);


            if (error) throw error;


            // Nullstiller importen

            pendingImport = [];

            $("import-dialog").close();


            // Oppdaterer dashboardet

            await loadData();

            notify(
                `${importCount} gjester er importert.`
            );

        } catch (error) {

            console.error(error);

            if ($("import-dialog").open) {

                $("import-error").textContent =

                    error.code === "23505"

                        ? "En eller flere gjester finnes allerede. Oppdater oversikten og prøv igjen."

                        : "Kunne ikke importere gjestelisten.";

                $("import-error").hidden = false;

            } else {

                notify(

                    "Importen kan være gjennomført, men oversikten kunne ikke oppdateres.",

                    "error"

                );

            }

        } finally {

            importButton.disabled =
                pendingImport.length === 0;

            setLoading(false);

        }

    }
);


/* ========================================
   29. HJELPEFUNKSJONER FOR EXCEL
   ======================================== */

// Oppretter et regneark med kolonnebredder

function createExcelSheet(rows, columnWidths) {

    const worksheet = XLSX.utils.aoa_to_sheet(rows);

    worksheet["!cols"] = columnWidths.map(width => ({

        wch: width

    }));


    // Legger til autofilter

    if (worksheet["!ref"]) {

        worksheet["!autofilter"] = {

            ref: worksheet["!ref"]

        };

    }

    return worksheet;

}


// Oppretter dato til filnavnet

function getExportDate() {

    const date = new Date();

    const year = date.getFullYear();

    const month = String(
        date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;

}


// Konverterer mathensyn til lesbar tekst

function getDietaryText(guest) {

    return (guest.dietary_options || [])

        .map(option =>
            dietaryLabels[option] || option
        )

        .join(", ");

}


// Returnerer Ja, Nei eller Ikke svart

function getAttendanceText(guest, day) {

    if (guest.status === "pending") {

        return "Ikke svart";

    }

    const attending = day === "friday"

        ? attendsFriday(guest)

        : attendsSaturday(guest);

    return attending ? "Ja" : "Nei";

}


/* ========================================
   30. EKSPORT AV HELE GJESTELISTEN
   ======================================== */

$("export-button").addEventListener("click", () => {

    try {

        const workbook = XLSX.utils.book_new();


        // ARK 1: GJESTELISTE

        const guestRows = [

            [

                "Navn",

                "Status",

                "Fredag",

                "Lørdag",

                "Mathensyn",

                "Utdypende informasjon",

                "Svardato"

            ],

            ...guests.map(guest => [

                guest.full_name,

                statusLabels[guest.status],

                getAttendanceText(guest, "friday"),

                getAttendanceText(guest, "saturday"),

                getDietaryText(guest),

                guest.dietary_requirements || "",

                formatDate(guest.responded_at)

            ])

        ];

        const guestSheet = createExcelSheet(

            guestRows,

            [30, 20, 15, 15, 35, 55, 15]

        );

        XLSX.utils.book_append_sheet(

            workbook,

            guestSheet,

            "Gjesteliste"

        );


        // ARK 2: STATISTIKK

        const statisticsRows = [

            ["Kategori", "Antall"],

            ["Totalt inviterte", guests.length],

            ["Kommer fredag",
                guests.filter(attendsFriday).length],

            ["Kommer lørdag",
                guests.filter(attendsSaturday).length],

            ["Kommer ikke",
                guests.filter(
                    guest => guest.status === "declined"
                ).length],

            ["Ikke svart",
                guests.filter(
                    guest => guest.status === "pending"
                ).length],

            ["Gjester med mathensyn",
                guests.filter(hasDietary).length]

        ];

        const statisticsSheet = createExcelSheet(

            statisticsRows,

            [30, 15]

        );

        XLSX.utils.book_append_sheet(

            workbook,

            statisticsSheet,

            "Statistikk"

        );


        // ARK 3: ALLERGISTATISTIKK

        const dietaryStatisticsRows = [

            ["Mathensyn", "Fredag", "Lørdag", "Totalt"],

            ...getDietaryStatistics().map(item => [

                item.label,

                item.friday,

                item.saturday,

                item.total

            ])

        ];

        const dietaryStatisticsSheet = createExcelSheet(

            dietaryStatisticsRows,

            [25, 15, 15, 15]

        );

        XLSX.utils.book_append_sheet(

            workbook,

            dietaryStatisticsSheet,

            "Mathensyn - statistikk"

        );


        // LASTER NED EXCEL-FILEN

        XLSX.writeFile(

            workbook,

            `Gjesteliste_${getExportDate()}.xlsx`

        );

        notify("Gjestelisten er eksportert.");

    } catch (error) {

        console.error(error);

        notify(

            "Kunne ikke eksportere gjestelisten.",

            "error"

        );

    }

});


/* ========================================
   31. EKSPORT AV ALLERGIER OG MATHENSYN
   ======================================== */

$("export-dietary-button").addEventListener(
    "click",
    () => {

        try {

            const workbook = XLSX.utils.book_new();


            // Henter alle gjester med mathensyn

            const dietaryGuests = guests.filter(
                hasDietary
            );


            // ARK 1: OPPTELLING

            const statisticsRows = [

                ["Mathensyn", "Fredag", "Lørdag", "Totalt"],

                ...getDietaryStatistics().map(item => [

                    item.label,

                    item.friday,

                    item.saturday,

                    item.total

                ])

            ];

            XLSX.utils.book_append_sheet(

                workbook,

                createExcelSheet(

                    statisticsRows,

                    [25, 15, 15, 15]

                ),

                "Opptelling"

            );


            // Hjelpefunksjon for gjesteark

            function createDietaryGuestSheet(list) {

                const rows = [

                    [

                        "Navn",

                        "Fredag",

                        "Lørdag",

                        "Mathensyn",

                        "Utdypende informasjon"

                    ],

                    ...list.map(guest => [

                        guest.full_name,

                        getAttendanceText(guest, "friday"),

                        getAttendanceText(guest, "saturday"),

                        getDietaryText(guest),

                        guest.dietary_requirements || ""

                    ])

                ];

                return createExcelSheet(

                    rows,

                    [30, 12, 12, 40, 60]

                );

            }


            // ARK 2: ALLE GJESTER MED MATHENSYN

            XLSX.utils.book_append_sheet(

                workbook,

                createDietaryGuestSheet(dietaryGuests),

                "Alle"

            );


            // ARK 3: FREDAG

            XLSX.utils.book_append_sheet(

                workbook,

                createDietaryGuestSheet(

                    dietaryGuests.filter(attendsFriday)

                ),

                "Fredag"

            );


            // ARK 4: LØRDAG

            XLSX.utils.book_append_sheet(

                workbook,

                createDietaryGuestSheet(

                    dietaryGuests.filter(attendsSaturday)

                ),

                "Lørdag"

            );


            // LASTER NED EXCEL-FILEN

            XLSX.writeFile(

                workbook,

                `Mathensyn_${getExportDate()}.xlsx`

            );

            notify("Oversikten er eksportert.");

        } catch (error) {

            console.error(error);

            notify(

                "Kunne ikke eksportere mathensyn.",

                "error"

            );

        }

    }
);



/* ========================================
   32. INITIALISER DASHBOARDET
   ======================================== */

async function initializeDashboard() {

    setLoading(true);

    try {

        // Nullstiller søk og filtrering

        $("guest-search").value = "";

        $("status-filter").value = "all";

        currentDietaryFilter = "";
        guestSortAscending = true;
        $("pending-filter").value = "pending";


        // Nullstiller aktiv fane

        document.querySelectorAll(".tab-button")
            .forEach(button => {

                button.classList.toggle(

                    "active",

                    button.dataset.tab === "guests"

                );

            });


        // Viser gjestefanen som standard

        document.querySelectorAll(".tab-content")
            .forEach(content => {

                content.hidden =
                    content.id !== "guests-tab";

            });


        // Henter gjester og RSVP-svar

        await loadData();


        // Viser dashboardet etter at data er hentet

        showDashboard();


    } finally {

        setLoading(false);

    }

}


/* ========================================
   33. SORTERING ETTER ETTERNAVN
   ======================================== */

// Norsk alfabet, inkludert Æ, Ø og Å.
// Siste ord i fullt navn brukes som etternavn.
const nameCollator = new Intl.Collator("nb-NO", { sensitivity: "base" });

function getSurname(name) {
    return name.trim().split(/\s+/).pop() || "";
}

function compareGuestNames(a, b) {
    return nameCollator.compare(getSurname(a.full_name), getSurname(b.full_name))
        || nameCollator.compare(a.full_name, b.full_name)
        || String(a.id).localeCompare(String(b.id));
}

$("guest-name-sort").addEventListener("click", () => {
    guestSortAscending = !guestSortAscending;
    renderGuestTable();
});


/* ========================================
   34. SVAR TIL MANUELL BEHANDLING
   ======================================== */

const pendingReasonLabels = {
    unknown_guest: "Navnet finnes ikke i gjestelisten",
    ambiguous_name: "Flere gjester matcher navnet",
    duplicate_submission: "Samme gjest flere ganger i innsendingen",
    already_responded: "Gjesten har allerede svart"
};

const reviewStatusLabels = {
    pending: "Til behandling",
    approved: "Godkjent",
    rejected: "Avvist"
};

// Beregner antall tegn som må endres for å få to navn like.
// Brukes kun til forslag, aldri til automatisk godkjenning.
function nameDistance(a, b) {
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);

    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        for (let j = 1; j <= b.length; j++) {
            row[j] = Math.min(
                previous[j] + 1,
                row[j - 1] + 1,
                previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
        }
        previous = row;
    }

    return previous[b.length];
}

function similarity(a, b) {
    a = normalizeName(a);
    b = normalizeName(b);
    const longest = Math.max(a.length, b.length);
    return longest ? 1 - nameDistance(a, b) / longest : 0;
}

function suggestGuests(item) {
    // Direkte navnetreff vises først. Deretter sammenlignes både fullt navn og alias.
    return guests.map(guest => ({
        guest,
        matched: guest.id === item.matched_guest_id,
        score: Math.max(0, ...getGuestNames(guest).map(
            name => similarity(item.submitted_name, name)
        ))
    }))
        .filter(result => result.matched || result.score >= 0.55)
        .sort((a, b) => Number(b.matched) - Number(a.matched)
            || b.score - a.score || compareGuestNames(a.guest, b.guest))
        .slice(0, 5);
}

// Bruker tekstnoder fremfor innerHTML for alle gjestedata.
function appendReviewDetail(container, label, value) {
    const paragraph = createElement("p", "review-detail");
    paragraph.append(createElement("strong", "", label + ": "), document.createTextNode(value || "–"));
    container.appendChild(paragraph);
}

function appendAnswerDetails(container, answer) {
    appendReviewDetail(container, "Svar", statusLabels[answer.status] || "Ukjent");
    const food = [
        getDietaryText(answer),
        answer.dietary_requirements
    ].filter(Boolean).join(" · ");
    appendReviewDetail(container, "Mathensyn", food || "Ingen oppgitt");
}

function renderPendingResponses() {
    const count = pendingResponses.filter(item => item.review_status === "pending").length;
    const badge = $("pending-count");
    badge.textContent = String(count);
    badge.hidden = count === 0;

    const filter = $("pending-filter").value;
    const list = $("pending-list");
    list.replaceChildren();

    const items = pendingResponses.filter(item =>
        filter === "all" || item.review_status === filter
    );

    $("pending-result-count").textContent = `${items.length} svar · ${count} til behandling`;

    if (!items.length) {
        list.appendChild(createElement("p", "empty-state", "Ingen svar i denne visningen."));
        return;
    }

    for (const item of items) {
        const card = createElement("article", "pending-card");
        const header = createElement("div", "pending-card-header");
        header.append(
            createElement("h3", "", item.submitted_name),
            createElement("span", `review-status review-status-${item.review_status}`,
                reviewStatusLabels[item.review_status] || "Ukjent")
        );
        card.append(header);
        card.appendChild(createElement("p", "pending-reason", pendingReasonLabels[item.reason] || "Må kontrolleres"));
        appendReviewDetail(card, "Mottatt", formatDate(item.created_at));
        appendAnswerDetails(card, item);

        const response = responses.find(response => response.id === item.response_id);
        if (response?.message?.trim()) {
            appendReviewDetail(card, "Melding", response.message);
        }

        const matched = guests.find(guest => guest.id === item.matched_guest_id);

        if (item.review_status === "pending") {
            if (matched) appendReviewDetail(card, "Navnetreff", matched.full_name);
            const button = createElement("button", "primary-button", "Behandle svar");
            button.type = "button";
            button.disabled = reviewNeedsRefresh;
            button.addEventListener("click", () => openReviewDialog(item.id));
            card.appendChild(button);
        } else {
            if (item.review_status === "approved") {
                appendReviewDetail(card, "Koblet til", matched?.full_name || "Gjest ikke lenger i listen");
            }
            appendReviewDetail(card, "Behandlet", formatDate(item.reviewed_at));
            // Tidligere svar beholdes i historikken når et svar erstattes.
            if (item.previous_answer) {
                const history = createElement("div", "review-current-answer");
                history.appendChild(createElement("strong", "", "Tidligere svar"));
                appendAnswerDetails(history, item.previous_answer);
                appendReviewDetail(history, "Tidligere svardato", formatDate(item.previous_answer.responded_at));
                card.appendChild(history);
            }
        }
        list.appendChild(card);
    }
}

$("pending-filter").addEventListener("change", renderPendingResponses);


/* ========================================
   35. GODKJENN, OPPRETT ELLER AVVIS SVAR
   ======================================== */

function getActiveReview() {
    return pendingResponses.find(item => item.id === activeReviewId && item.review_status === "pending");
}

function showReviewError(message = "") {
    $("review-error").textContent = message;
    $("review-error").hidden = !message;
}

function appendGuestOption(group, guest) {
    const option = new Option(
        `${guest.full_name} – ${statusLabels[guest.status] || "Ukjent"}`,
        guest.id
    );
    group.appendChild(option);
}

function openReviewDialog(id) {
    if (reviewBusy || reviewNeedsRefresh) return;

    const item = pendingResponses.find(entry => entry.id === id && entry.review_status === "pending");
    if (!item) return;

    activeReviewId = id;
    $("review-form").reset();
    $("review-action").value = "approve";
    $("review-new-name").value = item.submitted_name;
    $("review-reject-confirmation").hidden = true;
    showReviewError();

    const summary = $("review-summary");
    summary.replaceChildren();
    appendReviewDetail(summary, "Innsendt navn", item.submitted_name);
    appendReviewDetail(summary, "Årsak", pendingReasonLabels[item.reason] || "Må kontrolleres");
    appendAnswerDetails(summary, item);

    const response = responses.find(response => response.id === item.response_id);
    if (response?.message?.trim()) {
        appendReviewDetail(summary, "Melding", response.message);
    }

    // Ingen gjest velges automatisk, selv ved et godt navnetreff.
    const select = $("review-guest");
    select.replaceChildren(new Option("Velg en gjest …", ""));

    const suggestions = suggestGuests(item);
    const suggestedIds = new Set(suggestions.map(result => result.guest.id));

    if (suggestions.length) {
        const suggestedGroup = document.createElement("optgroup");
        suggestedGroup.label = "Mulige treff";
        for (const suggestion of suggestions) appendGuestOption(suggestedGroup, suggestion.guest);
        select.appendChild(suggestedGroup);
    }

    const otherGroup = document.createElement("optgroup");
    otherGroup.label = suggestions.length ? "Øvrige gjester" : "Alle gjester";
    guests.slice().sort(compareGuestNames).forEach(guest => {
        if (!suggestedIds.has(guest.id)) appendGuestOption(otherGroup, guest);
    });
    if (otherGroup.children.length) select.appendChild(otherGroup);

    select.value = "";
    updateReviewFields();
    $("review-dialog").showModal();
}

function updateReviewFields() {
    const item = getActiveReview();
    if (!item) return;

    const create = $("review-action").value === "create";
    const guest = guests.find(entry => entry.id === $("review-guest").value);
    const requiresReplace = !create && guest && guest.status !== "pending";

    $("review-existing").hidden = create;
    $("review-new").hidden = !create;
    $("review-new-name").required = create;
    $("review-guest").required = !create;

    // Viser et eventuelt eksisterende svar før administrator kan erstatte det.
    const current = $("review-current-answer");
    current.replaceChildren();
    current.hidden = create || !guest;
    if (!create && guest) {
        current.appendChild(createElement("strong", "", "Gjeldende svar på gjestelisten"));
        appendAnswerDetails(current, guest);
        appendReviewDetail(current, "Svart dato", formatDate(guest.responded_at));
    }

    $("review-replace-label").hidden = !requiresReplace;
    $("review-replace").required = Boolean(requiresReplace);
    if (!requiresReplace) $("review-replace").checked = false;

    // Tilbyr alias dersom det innsendte navnet ikke allerede er kjent.
    const targetName = create ? $("review-new-name").value : guest?.full_name;
    const aliasKnown = !create && guest && getGuestNames(guest).some(
        name => normalizeName(name) === normalizeName(item.submitted_name)
    );
    const canAddAlias = targetName?.trim()
        && normalizeName(targetName) !== normalizeName(item.submitted_name) && !aliasKnown;

    $("review-alias-label").hidden = !canAddAlias;
    if (!canAddAlias) $("review-add-alias").checked = false;
    $("review-save").textContent = create ? "Opprett og godkjenn" : "Godkjenn svar";
}

function resetReviewChoices() {
    $("review-replace").checked = false;
    $("review-add-alias").checked = false;
    $("review-reject-confirmation").hidden = true;
    showReviewError();
    updateReviewFields();
}

$("review-action").addEventListener("change", resetReviewChoices);
$("review-guest").addEventListener("change", resetReviewChoices);
$("review-new-name").addEventListener("input", () => {
    $("review-add-alias").checked = false;
    updateReviewFields();
});

function setReviewBusy(busy) {
    reviewBusy = busy;
    $("review-dialog").querySelectorAll("button, input, select").forEach(control => {
        control.disabled = busy;
    });
    $("review-dialog").setAttribute("aria-busy", String(busy));
}

$("review-dialog").addEventListener("cancel", event => {
    if (reviewBusy) event.preventDefault();
});

$("review-dialog").addEventListener("close", () => {
    activeReviewId = null;
    $("review-summary").replaceChildren();
    $("review-current-answer").replaceChildren();
    $("review-guest").replaceChildren();
    $("review-new-name").value = "";
});

// All behandling skjer i den tilgangskontrollerte SQL-funksjonen.
// Ingen direkte skriving til pending_responses fra nettleseren.
async function saveReview(action) {
    const item = getActiveReview();
    if (!item || reviewBusy || reviewNeedsRefresh) return;

    const guest = guests.find(entry => entry.id === $("review-guest").value);
    const newName = $("review-new-name").value.trim().replace(/\s+/g, " ");
    const replace = action === "approve" && guest?.status !== "pending";

    if (action === "approve" && !guest) {
        showReviewError("Velg gjesten svaret skal knyttes til.");
        return;
    }

    if (replace && !$("review-replace").checked) {
        showReviewError("Du må bekrefte at det tidligere svaret skal erstattes.");
        return;
    }

    if (action === "create" && !newName) {
        showReviewError("Skriv inn navnet til den nye gjesten.");
        return;
    }

    const parameters = {
        p_pending_id: item.id,
        p_action: action,
        p_guest_id: action === "approve" ? guest.id : null,
        p_new_name: action === "create" ? newName : null,
        p_replace: Boolean(replace && $("review-replace").checked),
        p_add_alias: action !== "reject"
            && !$("review-alias-label").hidden
            && $("review-add-alias").checked
    };

    const sessionVersion = dataSessionVersion;
    let committed = false;
    showReviewError();
    setReviewBusy(true);

    try {
        const { error } = await db.rpc("review_pending_response", parameters);
        if (error) throw error;
        committed = true;

        if (sessionVersion !== dataSessionVersion) return;
        $("review-dialog").close();

        // Ikke gjør samme behandling mulig igjen hvis nettverket feiler under oppdatering.
        reviewNeedsRefresh = true;
        setLoading(true);
        await loadData();
        notify(action === "reject" ? "Svaret er avvist." : "Svaret er godkjent og registrert.");
    } catch (error) {
        console.error(error);
        if (sessionVersion !== dataSessionVersion) return;

        if (committed) {
            reviewNeedsRefresh = true;
            renderPendingResponses();
            notify("Svaret er lagret, men oversikten kunne ikke oppdateres. Trykk Oppdater før du fortsetter.", "error");
        } else {
            showReviewError(error.message || "Kunne ikke behandle svaret. Oppdater oversikten og kontroller på nytt.");
        }
    } finally {
        setReviewBusy(false);
        if (sessionVersion === dataSessionVersion) setLoading(false);
    }
}

$("review-form").addEventListener("submit", event => {
    event.preventDefault();
    // Avvisning har sin egen bekreftelse og trenger ikke gjestefeltene.
    if (!$("review-reject-confirmation").hidden) return;
    saveReview($("review-action").value);
});

$("review-reject").addEventListener("click", () => {
    $("review-reject-confirmation").hidden = false;
});

$("review-cancel-reject").addEventListener("click", () => {
    $("review-reject-confirmation").hidden = true;
});

$("review-confirm-reject").addEventListener("click", () => saveReview("reject"));


/* ========================================
   36. START ADMIN-SIDEN
   ======================================== */

// Kontrollerer innlogging når siden åpnes

initialize();
