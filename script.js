// Mapeamento das subcategorias filhas de cada seção principal
const configData = {
    "filmes": ["animados", "real", "doramas", "animes"],
    "series": ["desenhos", "animes", "novelas", "real", "doramas"],
    "livros": ["fisico", "webtoon", "manga", "bgl"],
    "jogos": ["geral"]
};

// Variáveis globais para controlar a navegação e armazenar os dados
let currentPage = "filmes";
let currentCategory = "";
let currentStatusFilter = "visto";
let allTreasures = [];

let lastPage = "";
let lastCategory = "";
let lastStatus = "";

let editingItemId = null;

// Configuração do Firebase
const firebaseConfig = {
    apiKey: "AIzaSyDll77grW7wwWs_ZGhpPKdJcFHjZH1LUe4",
    authDomain: "dream-page-c0436.firebaseapp.com",
    projectId: "dream-page-c0436",
    storageBucket: "dream-page-c0436.firebasestorage.app",
    messagingSenderId: "546123701437",
    appId: "1:546123701437:web:4f6817ca23248b384e6bd4",
    measurementId: "G-Y80W54XGRZ"
};

// Inicialização do Firebase
firebase.initializeApp(firebaseConfig);

const database = firebase.database();
const auth = firebase.auth();

// Referência individual da biblioteca do usuário
let userTreasuresRef = null;
let firebaseListenerStarted = false;

// Controle de sessão de 30 segundos
const logoutDelay = 30000;
const exitStorageKey = "dreamPageLastExit";
let logoutTimer = null;

function iniciarContagemLogout() {
    clearTimeout(logoutTimer);

    localStorage.setItem(exitStorageKey, Date.now().toString());

    logoutTimer = setTimeout(() => {
        if (document.hidden && auth.currentUser) {
            auth.signOut();
        }
    }, logoutDelay);
}

document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
        iniciarContagemLogout();
    } else {
        const lastExit = Number(localStorage.getItem(exitStorageKey));

        clearTimeout(logoutTimer);

        if (lastExit && Date.now() - lastExit >= logoutDelay) {
            auth.signOut();
        } else {
            localStorage.removeItem(exitStorageKey);
        }
    }
});

window.addEventListener("pagehide", () => {
    localStorage.setItem(exitStorageKey, Date.now().toString());
});

// --- AUTENTICAÇÃO PRIVADA ---

async function checkPassword() {
    const email = document.getElementById("email-input").value.trim();
    const password = document.getElementById("password-input").value;
    const errorMsg = document.getElementById("error-msg");

    errorMsg.style.display = "none";

    try {
        await auth.signInWithEmailAndPassword(email, password);
    } catch (error) {
        console.error("Erro de autenticação:", error);

        errorMsg.textContent = `Erro ao entrar: ${error.code}`;
        errorMsg.style.display = "block";
    }
}

// Permite entrar pressionando Enter
document.getElementById("password-input")
    .addEventListener("keypress", function(e) {
        if (e.key === "Enter") {
            checkPassword();
        }
    });

// Verifica a sessão autenticada
auth.onAuthStateChanged(async user => {
    const loginScreen = document.getElementById("login-screen");
    const mainContent = document.getElementById("main-content");
    const floatingBtn = document.getElementById("add-floating-btn");

    if (!user) {
        if (userTreasuresRef && firebaseListenerStarted) {
            userTreasuresRef.off("value");
        }

        userTreasuresRef = null;
        firebaseListenerStarted = false;
        allTreasures = [];

        loginScreen.style.display = "block";
        mainContent.style.display = "none";
        floatingBtn.style.display = "none";

        return;
    }

    // Verifica se passaram 30 segundos desde a última saída
    const lastExit = Number(localStorage.getItem(exitStorageKey));

    if (lastExit && Date.now() - lastExit >= logoutDelay) {
        localStorage.removeItem(exitStorageKey);
        await auth.signOut();
        return;
    }

    localStorage.removeItem(exitStorageKey);

    try {
        // Verifica se o UID está autorizado
        const authorization = await database
            .ref(`authorizedUsers/${user.uid}`)
            .once("value");

        if (auth.currentUser?.uid !== user.uid) {
            return;
        }

        if (authorization.val() !== true) {
            await auth.signOut();
            return;
        }

        // Cada usuário possui sua própria biblioteca
        userTreasuresRef = database.ref(
            `users/${user.uid}/treasures`
        );

        loginScreen.style.display = "none";
        mainContent.style.display = "block";
        floatingBtn.style.display = "flex";

        listenToFirebase();

    } catch (error) {
        console.error("Erro ao verificar autorização:", error);
        await auth.signOut();
    }
});

// Encerrar sessão manualmente
function logout() {
    auth.signOut()
        .catch(error => {
            console.error("Erro ao sair:", error);
        });
}

// --- 2. SINCRONIZAÇÃO EM TEMPO REAL ---

function listenToFirebase() {
    if (!userTreasuresRef || firebaseListenerStarted) {
        return;
    }

    firebaseListenerStarted = true;

    userTreasuresRef.on("value", snapshot => {
        allTreasures = [];

        const data = snapshot.val();

        if (data) {
            Object.keys(data).forEach(key => {
                allTreasures.push({
                    id: key,
                    ...data[key]
                });
            });
        }

        renderGrids();
    }, error => {
        console.error("Erro ao carregar biblioteca:", error);
    });
}

// --- 3. CONTROLE DE TELAS E NAVEGAÇÃO ---

function switchPage(pageId, element) {
    document.getElementById("subpage-view").classList.remove("active");
    document.getElementById("back-btn").style.display = "none";

    document.querySelectorAll(".nav-btn").forEach(btn => {
        btn.classList.remove("active");
    });

    if (element) {
        element.classList.add("active");
    }

    document.querySelectorAll(".container .page").forEach(page => {
        page.classList.remove("active");
    });

    const targetPage = document.getElementById(pageId);

    if (targetPage) {
        targetPage.classList.add("active");
    }

    currentPage = pageId;
    currentCategory = "";
}

function openSubPage(pageId, categoryId) {
    currentPage = pageId;
    currentCategory = categoryId;

    document.querySelectorAll(".container .page").forEach(page => {
        page.classList.remove("active");
    });

    const subpageView = document.getElementById("subpage-view");
    subpageView.classList.add("active");

    const formattedTitle =
        `${pageId.toUpperCase()} ➔ ${categoryId.toUpperCase()}`;

    document.getElementById("subpage-title").textContent = formattedTitle;

    const backBtn = document.getElementById("back-btn");

    backBtn.style.display = "inline-block";
    backBtn.onclick = () => switchPage(pageId, null);

    filterStatusView(currentStatusFilter);
}

function filterStatusView(statusId) {
    currentStatusFilter = statusId;

    document.querySelectorAll(".status-nav-btn").forEach(btn => {
        btn.classList.remove("active");
    });

    const activeBtn = document.getElementById(`btn-status-${statusId}`);

    if (activeBtn) {
        activeBtn.classList.add("active");
    }

    document.querySelectorAll(".status-container-view").forEach(container => {
        container.style.display = "none";
    });

    const targetContainer = document.getElementById(
        `status-content-${statusId}`
    );

    if (targetContainer) {
        targetContainer.style.display = "block";
    }

    renderGrids();
}

// --- 4. RENDERIZAÇÃO DO GRID E ORDENAÇÃO ---

function renderGrids() {
    const grids = {
        visto: document.getElementById("grid-visto"),
        emprocesso: document.getElementById("grid-emprocesso"),
        naovisto: document.getElementById("grid-naovisto")
    };

    Object.values(grids).forEach(grid => {
        if (grid) {
            grid.innerHTML = "";
        }
    });

    const filtered = allTreasures.filter(item => {
        return item.page === currentPage &&
            item.category === currentCategory;
    });

    filtered.sort((a, b) =>
        (a.name || "").localeCompare(
            b.name || "",
            "pt-BR",
            { sensitivity: "base" }
        )
    );

    filtered.forEach(item => {
        const gridTarget = grids[item.status];

        if (gridTarget) {
            const card = document.createElement("div");
            card.className = "item-card";

            const commentHTML =
                (item.comment && item.comment.trim() !== "")
                    ? `<span class="item-comment-icon"
                        title="${item.comment}">💬</span>`
                    : "";

            card.innerHTML = `
                <button class="delete-btn"
                    onclick="deleteItem('${item.id}', event)">X</button>

                <img src="${item.image || 'https://via.placeholder.com/180x240'}"
                    class="item-image"
                    alt="Capa"
                    title="Clique duas vezes para editar este item"
                    ondblclick="openEditModal('${item.id}')">

                <div class="item-info">
                    <h4 class="item-name">
                        ${item.name} ${commentHTML}
                    </h4>
                    <a href="${item.link || '#'}"
                        target="_blank"
                        class="item-link">Acessar</a>
                </div>
            `;

            gridTarget.appendChild(card);
        }
    });
}

// --- 5. ADICIONAR, EDITAR E REMOVER ITENS ---

function openModal() {
    editingItemId = null;

    document.getElementById("modal-title").textContent =
        "Adicionar Novo Tesouro";

    document.getElementById("item-modal").style.display = "flex";
    document.getElementById("form-page").value = currentPage;
    document.getElementById("form-comment").value = "";

    updateFormCategories();
}

function openEditModal(itemId) {
    const item = allTreasures.find(i => i.id === itemId);

    if (!item) {
        return;
    }

    editingItemId = itemId;

    document.getElementById("modal-title").textContent =
        "Editar Tesouro";

    document.getElementById("form-name").value = item.name || "";
    document.getElementById("form-image").value = item.image || "";
    document.getElementById("form-link").value = item.link || "";
    document.getElementById("form-comment").value = item.comment || "";
    document.getElementById("form-page").value = item.page || "filmes";

    updateFormCategories();

    document.getElementById("form-category").value =
        item.category || "";

    document.getElementById("form-status").value =
        item.status || "visto";

    document.getElementById("item-modal").style.display = "flex";
}

function closeModal() {
    editingItemId = null;

    document.getElementById("item-modal").style.display = "none";
    document.getElementById("form-name").value = "";
    document.getElementById("form-image").value = "";
    document.getElementById("form-link").value = "";
    document.getElementById("form-comment").value = "";
}

function updateFormCategories() {
    const selectedPage = document.getElementById("form-page").value;
    const categorySelect = document.getElementById("form-category");

    categorySelect.innerHTML = "";

    if (configData[selectedPage]) {
        configData[selectedPage].forEach(cat => {
            const option = document.createElement("option");

            option.value = cat;
            option.textContent =
                cat.charAt(0).toUpperCase() + cat.slice(1);

            categorySelect.appendChild(option);
        });
    }
}

// Salvar ou atualizar item na biblioteca do usuário
function addItem() {
    if (!auth.currentUser || !userTreasuresRef) {
        alert("Faça login para salvar seus itens.");
        return;
    }

    const name = document.getElementById("form-name").value.trim();
    const image = document.getElementById("form-image").value.trim();
    const link = document.getElementById("form-link").value.trim();
    const comment = document.getElementById("form-comment").value.trim();
    const page = document.getElementById("form-page").value;
    const category = document.getElementById("form-category").value;
    const status = document.getElementById("form-status").value;

    if (!name) {
        alert("O Nome/Título do item é obrigatório!");
        return;
    }

    const itemData = {
        name,
        image,
        link,
        comment,
        page,
        category,
        status
    };

    if (editingItemId) {
        userTreasuresRef.child(editingItemId)
            .update(itemData)
            .then(() => {
                closeModal();
                openSubPage(page, category);
                filterStatusView(status);
            })
            .catch(err => {
                alert("Erro ao atualizar dados: " + err.message);
            });

    } else {
        userTreasuresRef.push(itemData)
            .then(() => {
                closeModal();
                openSubPage(page, category);
                filterStatusView(status);
            })
            .catch(err => {
                alert("Erro ao salvar dados: " + err.message);
            });
    }
}

// Excluir item da biblioteca do usuário
function deleteItem(itemId, event) {
    event.stopPropagation();

    if (!userTreasuresRef || !auth.currentUser) {
        alert("Faça login para remover itens.");
        return;
    }

    if (confirm("Tem certeza que deseja remover este tesouro do seu baú remoto?")) {
        userTreasuresRef.child(itemId)
            .remove()
            .catch(err => {
                alert("Erro ao deletar: " + err.message);
            });
    }
}

// --- 6. PESQUISA EM TEMPO REAL E NORMALIZAÇÃO DE TEXTO ---

function filterItems() {
    const input = document.getElementById("search-input");
    const rawQuery = input.value.trim();

    if (rawQuery === "") {
        closeSearch();
        return;
    }

    const query = rawQuery
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

    const results = allTreasures.filter(item => {
        const normalizedName = (item.name || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();

        return normalizedName.includes(query);
    });

    const searchPage = document.getElementById("search-results-view");

    if (!searchPage.classList.contains("active")) {
        lastPage = currentPage;
        lastCategory = currentCategory;
        lastStatus = currentStatusFilter;
    }

    document.querySelectorAll(".container .page").forEach(page => {
        page.classList.remove("active");
        page.style.display = "none";
    });

    document.getElementById("main-nav").style.display = "none";
    document.getElementById("back-btn").style.display = "none";

    searchPage.style.display = "block";
    searchPage.classList.add("active");

    const grid = document.getElementById("grid-search-results");
    grid.innerHTML = "";

    if (results.length === 0) {
        grid.innerHTML = `
            <p style="grid-column: 1/-1; text-align: center; color: var(--text-secondary);">
                Nenhum tesouro encontrado para "${rawQuery}".
            </p>
        `;
        return;
    }

    results.sort((a, b) =>
        (a.name || "").localeCompare(
            b.name || "",
            "pt-BR",
            { sensitivity: "base" }
        )
    );

    const statusNome = {
        visto: "Finalizado",
        emprocesso: "Em Processo",
        naovisto: "Um dia!"
    };

    results.forEach(item => {
        const card = document.createElement("div");
        card.className = "item-card";

        const commentHTML =
            (item.comment && item.comment.trim() !== "")
                ? `<span class="item-comment-icon"
                    title="${item.comment}">💬</span>`
                : "";

        card.innerHTML = `
            <img src="${item.image || 'https://via.placeholder.com/180x240'}"
                class="item-image"
                title="Clique duas vezes para editar"
                ondblclick="openEditModal('${item.id}')">

            <div class="item-info">
                <h4 class="item-name">
                    ${item.name} ${commentHTML}
                </h4>
                <a class="item-link"
                    href="${item.link || '#'}"
                    target="_blank">Acessar</a>
            </div>

            <div class="item-tooltip">
                📂 ${item.page.toUpperCase()} <br>
                📁 ${item.category.toUpperCase()} <br>
                ⭐ ${statusNome[item.status]}
            </div>
        `;

        grid.appendChild(card);
    });
}

// Fecha a tela de busca e restaura a navegação anterior
function closeSearch() {
    const searchPage = document.getElementById("search-results-view");

    searchPage.style.display = "none";
    searchPage.classList.remove("active");

    document.getElementById("main-nav").style.display = "flex";

    document.querySelectorAll(".container .page").forEach(page => {
        page.style.display = "";
    });

    if (lastCategory !== "") {
        openSubPage(lastPage, lastCategory);
        filterStatusView(lastStatus);

    } else {
        const btn = [...document.querySelectorAll(".nav-btn")]
            .find(btn => btn.textContent.toLowerCase() === lastPage);

        switchPage(lastPage, btn);
    }
}
