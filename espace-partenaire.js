// Configuration Firebase
const firebaseConfig = {
    apiKey: "AIzaSyDwaX8mT0dze3AWY15mQMfbcuAolzCCvvI",
    authDomain: "flex-421be.firebaseapp.com",
    projectId: "flex-421be",
    storageBucket: "flex-421be.firebasestorage.app",
    messagingSenderId: "836521847175",
    appId: "1:836521847175:web:e85e459dde8c58975b8b22",
    measurementId: "G-WMVHCZ6Z7N"
};

// Initialisation Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// Variables globales
let currentEvents = [];
let selectedEvent = null;
let eventParticipants = [];
let currentFilter = 'all';
const PARTNER_PASSWORD = "TOS"; // Mot de passe partenaire

// Événements partenaires à afficher
const PARTNER_EVENTS = [
    "Au-delà des Illusions",
    "Au-delà des illusions (VIP)",
    "au-dela des illusions",
    "au-delà des illusions",
    "Illusions VIP",
    "VIP Illusions"
];

// Initialisation de la page
document.addEventListener('DOMContentLoaded', function() {
    console.log('🔄 Initialisation de l\'Espace Partenaire...');
    
    // Vérifier si l'utilisateur est déjà connecté
    const isLoggedIn = localStorage.getItem('partnerLoggedIn') === 'true';
    
    if (isLoggedIn) {
        showMainScreen();
        loadPartnerEvents();
    } else {
        showPasswordScreen();
    }
    
    // Configurer les écouteurs d'événements
    setupEventListeners();
});

// Configurer les écouteurs d'événements
function setupEventListeners() {
    // Afficher/masquer le mot de passe
    document.getElementById('togglePassword').addEventListener('click', function() {
        const passwordInput = document.getElementById('passwordInput');
        const icon = this.querySelector('i');
        
        if (passwordInput.type === 'password') {
            passwordInput.type = 'text';
            icon.classList.remove('fa-eye');
            icon.classList.add('fa-eye-slash');
        } else {
            passwordInput.type = 'password';
            icon.classList.remove('fa-eye-slash');
            icon.classList.add('fa-eye');
        }
    });
    
    // Soumission du mot de passe avec Enter
    document.getElementById('passwordInput').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            checkPassword();
        }
    });
    
    // Recherche de participants
    const searchInput = document.getElementById('searchParticipant');
    if (searchInput) {
        searchInput.addEventListener('input', function() {
            filterParticipants(this.value);
        });
    }
}

// Afficher l'écran de mot de passe
function showPasswordScreen() {
    document.getElementById('passwordScreen').style.display = 'block';
    document.getElementById('mainScreen').style.display = 'none';
    document.getElementById('passwordInput').value = '';
    document.getElementById('passwordInput').focus();
}

// Afficher l'écran principal
function showMainScreen() {
    document.getElementById('passwordScreen').style.display = 'none';
    document.getElementById('mainScreen').style.display = 'block';
}

// Vérifier le mot de passe
function checkPassword() {
    const passwordInput = document.getElementById('passwordInput');
    const errorElement = document.getElementById('passwordError');
    const password = passwordInput.value.trim();
    
    // Réinitialiser l'erreur
    errorElement.textContent = '';
    
    if (!password) {
        errorElement.textContent = 'Veuillez entrer le mot de passe';
        passwordInput.focus();
        return;
    }
    
    if (password === PARTNER_PASSWORD) {
        // Mot de passe correct
        localStorage.setItem('partnerLoggedIn', 'true');
        showMainScreen();
        loadPartnerEvents();
    } else {
        errorElement.textContent = 'Mot de passe incorrect. Essayez TOS';
        passwordInput.value = '';
        passwordInput.focus();
        
        // Animation d'erreur
        passwordInput.style.animation = 'shake 0.5s ease-in-out';
        setTimeout(() => {
            passwordInput.style.animation = '';
        }, 500);
    }
}

// Déconnexion
function logout() {
    localStorage.removeItem('partnerLoggedIn');
    showPasswordScreen();
}

// Charger les événements partenaires
async function loadPartnerEvents() {
    const eventsGrid = document.getElementById('eventsGrid');
    eventsGrid.innerHTML = `
        <div class="loading-state">
            <i class="fas fa-spinner fa-spin"></i>
            <p>Chargement des événements partenaires...</p>
        </div>
    `;
    
    try {
        console.log('🔄 Chargement des événements partenaires...');
        
        // Récupérer tous les événements publiés
        const snapshot = await db.collection('publications').get();
        
        currentEvents = [];
        
        if (!snapshot.empty) {
            snapshot.forEach(doc => {
                const event = doc.data();
                const eventTitle = event.title || '';
                const eventTitleLower = eventTitle.toLowerCase();
                
                // Vérifier si l'événement correspond à un événement partenaire
                const isPartnerEvent = PARTNER_EVENTS.some(partnerEvent => 
                    eventTitleLower.includes(partnerEvent.toLowerCase()) ||
                    eventTitleLower.includes('illusions')
                );
                
                // Filtrer uniquement les événements partenaires
                if (event.category === 'evenement' && 
                    event.status === 'published' && 
                    isPartnerEvent) {
                    
                    // Déterminer le type d'événement
                    let eventType = 'standard';
                    if (eventTitleLower.includes('vip')) {
                        eventType = 'vip';
                    }
                    
                    currentEvents.push({
                        id: doc.id,
                        ...event,
                        eventType: eventType,
                        eventDate: event.ticketInfo?.date || event.date,
                        eventLocation: event.ticketInfo?.lieu || event.lieu,
                        ticketPrice: event.ticketInfo?.prix || event.prix,
                        eventTime: event.ticketInfo?.heure
                    });
                }
            });
        }
        
        // Charger les statistiques pour chaque événement
        await loadEventStats();
        
        // Mettre à jour l'affichage
        updateEventsDisplay();
        
        console.log(`✅ ${currentEvents.length} événements partenaires chargés`);
        
    } catch (error) {
        console.error('❌ Erreur chargement événements partenaires:', error);
        showError('Erreur de chargement des événements');
    }
}

// Charger les statistiques des événements
async function loadEventStats() {
    if (currentEvents.length === 0) return;
    
    console.log('📊 Chargement des statistiques des événements...');
    
    for (const event of currentEvents) {
        try {
            // Récupérer les tickets pour cet événement
            const ticketsSnapshot = await db.collection('ticketOrders').get();
            
            let ticketsSold = 0;
            let totalRevenue = 0;
            let participants = [];
            
            ticketsSnapshot.forEach(doc => {
                const ticket = doc.data();
                
                if (ticket.eventId === event.id && ticket.status === 'accepted') {
                    ticketsSold++;
                    
                    const ticketPrice = parseInt(ticket.totalAmount || ticket.ticketPrice || 0);
                    totalRevenue += ticketPrice;
                    
                    participants.push({
                        id: doc.id,
                        ...ticket,
                        orderDate: ticket.orderDate || new Date().toISOString(),
                        paymentMethodDisplay: getPaymentMethodName(ticket.paymentMethod)
                    });
                }
            });
            
            // Ajouter les statistiques à l'événement
            event.ticketsSold = ticketsSold;
            event.totalRevenue = totalRevenue;
            event.participants = participants;
            
        } catch (error) {
            console.error(`❌ Erreur statistiques événement ${event.id}:`, error);
            event.ticketsSold = 0;
            event.totalRevenue = 0;
            event.participants = [];
        }
    }
    
    // Mettre à jour les totaux globaux
    updateGlobalStats();
}

// Mettre à jour les statistiques globales
function updateGlobalStats() {
    const totalTickets = currentEvents.reduce((sum, event) => sum + (event.ticketsSold || 0), 0);
    const totalRevenue = currentEvents.reduce((sum, event) => sum + (event.totalRevenue || 0), 0);
    
    document.getElementById('totalTickets').textContent = totalTickets;
    document.getElementById('totalRevenue').textContent = formatPrice(totalRevenue);
}

// Mettre à jour l'affichage des événements
function updateEventsDisplay() {
    const eventsGrid = document.getElementById('eventsGrid');
    
    if (currentEvents.length === 0) {
        eventsGrid.innerHTML = `
            <div class="no-data-message">
                <i class="fas fa-calendar-times"></i>
                <h4>Aucun événement partenaire trouvé</h4>
                <p>Les événements "Au-delà des Illusions" apparaîtront ici</p>
            </div>
        `;
        return;
    }
    
    // Filtrer les événements selon le filtre actuel
    let filteredEvents = currentEvents;
    
    if (currentFilter === 'au-dela') {
        filteredEvents = currentEvents.filter(event => 
            !event.title?.toLowerCase().includes('vip')
        );
    } else if (currentFilter === 'vip') {
        filteredEvents = currentEvents.filter(event => 
            event.title?.toLowerCase().includes('vip')
        );
    }
    
    // Trier par date (les plus récents d'abord)
    filteredEvents.sort((a, b) => {
        const dateA = a.eventDate || '';
        const dateB = b.eventDate || '';
        return new Date(dateB) - new Date(dateA);
    });
    
    eventsGrid.innerHTML = filteredEvents.map(event => createEventCard(event)).join('');
}

// Créer une carte d'événement
function createEventCard(event) {
    const formattedDate = event.eventDate ? formatEventDate(event.eventDate) : 'Date non définie';
    const location = event.eventLocation || 'Lieu non défini';
    const price = event.ticketPrice || 0;
    const isVIP = event.eventType === 'vip';
    
    return `
        <div class="event-card" onclick="showEventDetails('${event.id}')">
            <div class="event-image" style="background-image: url('${event.image || 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80'}')">
                <div class="event-overlay">
                    <h4>${event.title || 'Événement sans titre'}</h4>
                    <div class="event-date">${formattedDate}</div>
                    ${isVIP ? `
                    <div class="event-vip-badge">
                        <i class="fas fa-crown"></i>
                        VIP
                    </div>
                    ` : ''}
                </div>
            </div>
            <div class="event-content">
                <div class="event-stats">
                    <div class="event-stat">
                        <span class="event-stat-value">${event.ticketsSold || 0}</span>
                        <span class="event-stat-label">Tickets vendus</span>
                    </div>
                    <div class="event-stat">
                        <span class="event-stat-value">${formatPrice(event.totalRevenue || 0)}</span>
                        <span class="event-stat-label">Revenus</span>
                    </div>
                    <div class="event-stat">
                        <span class="event-stat-value">${event.participants?.length || 0}</span>
                        <span class="event-stat-label">Participants</span>
                    </div>
                </div>
                
                <div class="event-info">
                    <div class="event-info-item">
                        <i class="fas fa-map-marker-alt"></i>
                        <span>${location}</span>
                    </div>
                    <div class="event-info-item">
                        <i class="fas fa-tag"></i>
                        <span>${formatPrice(price)}</span>
                    </div>
                    ${event.eventTime ? `
                    <div class="event-info-item">
                        <i class="fas fa-clock"></i>
                        <span>${event.eventTime}</span>
                    </div>
                    ` : ''}
                </div>
                
                <div class="event-actions">
                    <button class="btn-view" onclick="event.stopPropagation(); showEventDetails('${event.id}')">
                        <i class="fas fa-eye"></i>
                        Voir les participants
                    </button>
                </div>
            </div>
        </div>
    `;
}

// Filtrer les événements
function filterEvents(filter) {
    currentFilter = filter;
    
    // Mettre à jour les boutons de filtre
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    event.target.classList.add('active');
    
    updateEventsDisplay();
}

// Afficher les détails d'un événement
async function showEventDetails(eventId) {
    const event = currentEvents.find(e => e.id === eventId);
    if (!event) return;
    
    selectedEvent = event;
    
    // Récupérer les participants détaillés
    eventParticipants = await getEventParticipants(eventId);
    
    // Mettre à jour le titre du modal
    document.getElementById('modalEventTitle').textContent = event.title || 'Événement';
    
    // Mettre à jour le compteur de participants
    document.getElementById('participantsCount').textContent = eventParticipants.length;
    
    // Mettre à jour les statistiques
    document.getElementById('statsTickets').textContent = event.ticketsSold || 0;
    document.getElementById('statsRevenue').textContent = formatPrice(event.totalRevenue || 0);
    document.getElementById('statsUnique').textContent = eventParticipants.length;
    
    // Mettre à jour les méthodes de paiement
    updatePaymentMethods(eventParticipants);
    
    // Afficher la liste des participants
    displayParticipants(eventParticipants);
    
    // Afficher le modal
    document.getElementById('eventModal').style.display = 'flex';
    showTab('participants');
}

// Récupérer les participants d'un événement (VERSION COMPLÈTE COMME ADMIN-TICKET)
async function getEventParticipants(eventId) {
    try {
        console.log(`📋 Récupération participants pour événement: ${eventId}`);
        
        const ticketsSnapshot = await db.collection('ticketOrders').get();
        
        const participants = [];
        ticketsSnapshot.forEach(doc => {
            const ticket = doc.data();
            
            if (ticket.eventId === eventId && ticket.status === 'accepted') {
                participants.push({
                    id: doc.id,
                    ...ticket,
                    orderDate: ticket.orderDate || new Date().toISOString(),
                    paymentMethodDisplay: getPaymentMethodName(ticket.paymentMethod),
                    validatedDate: ticket.validatedDate || ticket.validatedAt || ticket.orderDate,
                    ticketNumber: ticket.orderNumber || `TICKET-${doc.id.slice(-8)}`,
                    amount: parseInt(ticket.totalAmount || ticket.ticketPrice || 0),
                    paymentPhone: ticket.paymentPhone || '',
                    // Informations complémentaires
                    validatedBy: ticket.validatedBy || 'admin@flex.com',
                    ticketLink: ticket.ticketLink || '',
                    receiptLink: ticket.receiptLink || '',
                    // Données pour l'affichage
                    displayName: ticket.userName || 'Participant',
                    displayPhone: ticket.userPhone || 'Non renseigné',
                    displayDate: formatDateTime(new Date(ticket.orderDate)),
                    displayAmount: formatPrice(ticket.totalAmount || ticket.ticketPrice),
                    displayMethod: getPaymentMethodName(ticket.paymentMethod)
                });
            }
        });
        
        // Trier par date (les plus récents d'abord)
        participants.sort((a, b) => {
            return new Date(b.orderDate) - new Date(a.orderDate);
        });
        
        console.log(`✅ ${participants.length} participants récupérés pour ${eventId}`);
        return participants;
        
    } catch (error) {
        console.error('❌ Erreur récupération participants:', error);
        return [];
    }
}

// Afficher la liste des participants (VERSION DÉTAILLÉE COMME ADMIN-TICKET)
function displayParticipants(participants) {
    const participantsList = document.getElementById('participantsList');
    
    if (participants.length === 0) {
        participantsList.innerHTML = `
            <div class="no-data-message">
                <i class="fas fa-users-slash"></i>
                <h4>Aucun participant</h4>
                <p>Aucun ticket validé pour cet événement</p>
            </div>
        `;
        return;
    }
    
    participantsList.innerHTML = participants.map((participant, index) => `
        <div class="participant-item">
            <div class="participant-avatar">
                ${getUserInitial(participant.displayName)}
            </div>
            <div class="participant-info">
                <div class="participant-name">
                    ${participant.displayName}
                    <span class="participant-ticket-number">
                        #${participant.ticketNumber}
                    </span>
                </div>
                <div class="participant-details">
                    <span class="participant-detail-item">
                        <i class="fas fa-phone"></i>
                        ${participant.displayPhone}
                        ${participant.paymentPhone ? ` (${participant.paymentPhone})` : ''}
                    </span>
                    <span class="participant-detail-item">
                        <i class="fas fa-credit-card"></i>
                        ${participant.displayMethod}
                    </span>
                    <span class="participant-detail-item">
                        <i class="fas fa-money-bill-wave"></i>
                        ${participant.displayAmount}
                    </span>
                    <span class="participant-detail-item">
                        <i class="fas fa-user-check"></i>
                        ${participant.validatedBy || 'Admin'}
                    </span>
                </div>
                
                <!-- Liens du ticket et reçu -->
                ${participant.ticketLink || participant.receiptLink ? `
                <div class="participant-links">
                    ${participant.ticketLink ? `
                    <a href="${participant.ticketLink}" target="_blank" class="ticket-link">
                        <i class="fas fa-ticket-alt"></i>
                        Voir le ticket
                    </a>
                    ` : ''}
                    ${participant.receiptLink ? `
                    <a href="${participant.receiptLink}" target="_blank" class="receipt-link">
                        <i class="fas fa-receipt"></i>
                        Voir le reçu
                    </a>
                    ` : ''}
                </div>
                ` : ''}
            </div>
            <div class="participant-meta">
                <div class="participant-date">
                    <i class="fas fa-calendar-alt"></i>
                    ${formatDateTime(new Date(participant.orderDate))}
                </div>
                <div class="participant-status">
                    <span class="status-badge status-accepted">
                        <i class="fas fa-check-circle"></i>
                        Validé
                    </span>
                </div>
            </div>
        </div>
    `).join('');
}

// Filtrer les participants
function filterParticipants(searchTerm) {
    if (!selectedEvent) return;
    
    const searchLower = searchTerm.toLowerCase();
    const filtered = eventParticipants.filter(participant => {
        return (
            (participant.displayName?.toLowerCase().includes(searchLower)) ||
            (participant.displayPhone?.includes(searchTerm)) ||
            (participant.paymentPhone?.includes(searchTerm)) ||
            (participant.ticketNumber?.toLowerCase().includes(searchLower))
        );
    });
    
    const participantsList = document.getElementById('participantsList');
    
    if (filtered.length === 0) {
        participantsList.innerHTML = `
            <div class="no-data-message">
                <i class="fas fa-search"></i>
                <h4>Aucun résultat</h4>
                <p>Aucun participant ne correspond à votre recherche</p>
            </div>
        `;
        return;
    }
    
    // Réafficher avec les participants filtrés
    participantsList.innerHTML = filtered.map((participant, index) => `
        <div class="participant-item">
            <div class="participant-avatar">
                ${getUserInitial(participant.displayName)}
            </div>
            <div class="participant-info">
                <div class="participant-name">
                    ${participant.displayName}
                    <span class="participant-ticket-number">
                        #${participant.ticketNumber}
                    </span>
                </div>
                <div class="participant-details">
                    <span class="participant-detail-item">
                        <i class="fas fa-phone"></i>
                        ${participant.displayPhone}
                    </span>
                    <span class="participant-detail-item">
                        <i class="fas fa-credit-card"></i>
                        ${participant.displayMethod}
                    </span>
                    <span class="participant-detail-item">
                        <i class="fas fa-money-bill-wave"></i>
                        ${participant.displayAmount}
                    </span>
                </div>
            </div>
            <div class="participant-date">
                ${formatDateTime(new Date(participant.orderDate))}
            </div>
        </div>
    `).join('');
}

// Mettre à jour les statistiques des méthodes de paiement
function updatePaymentMethods(participants) {
    const paymentMethods = {};
    
    participants.forEach(participant => {
        const method = participant.paymentMethod || 'other';
        const amount = parseInt(participant.totalAmount || participant.ticketPrice || 0);
        
        if (!paymentMethods[method]) {
            paymentMethods[method] = {
                count: 0,
                amount: 0,
                participants: []
            };
        }
        
        paymentMethods[method].count++;
        paymentMethods[method].amount += amount;
        paymentMethods[method].participants.push(participant);
    });
    
    const methodsList = document.getElementById('paymentMethods');
    
    if (Object.keys(paymentMethods).length === 0) {
        methodsList.innerHTML = `
            <div class="no-data-message">
                <i class="fas fa-credit-card"></i>
                <p>Aucune donnée de paiement disponible</p>
            </div>
        `;
        return;
    }
    
    methodsList.innerHTML = Object.entries(paymentMethods).map(([method, data]) => `
        <div class="method-item method-${method}">
            <div class="method-info">
                <div class="method-icon">
                    <i class="fas fa-${getPaymentMethodIcon(method)}"></i>
                </div>
                <div class="method-details">
                    <span class="method-name">${getPaymentMethodName(method)}</span>
                    <span class="method-count">${data.count} transaction${data.count > 1 ? 's' : ''}</span>
                </div>
            </div>
            <div class="method-stats">
                <span class="method-amount">${formatPrice(data.amount)}</span>
                <span class="method-percentage">${calculatePercentage(data.amount, participants)}% du total</span>
            </div>
        </div>
    `).join('');
}

// Calculer le pourcentage
function calculatePercentage(amount, participants) {
    if (participants.length === 0) return 0;
    
    const totalAmount = participants.reduce((sum, p) => 
        sum + parseInt(p.totalAmount || p.ticketPrice || 0), 0
    );
    
    if (totalAmount === 0) return 0;
    
    return Math.round((amount / totalAmount) * 100);
}

// Changer d'onglet dans le modal
function showTab(tabName) {
    // Mettre à jour les boutons d'onglets
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Activer le bouton cliqué
    const buttons = document.querySelectorAll('.tab-btn');
    buttons.forEach(btn => {
        if (btn.textContent.includes(tabName === 'participants' ? 'Participants' : 'Statistiques')) {
            btn.classList.add('active');
        }
    });
    
    // Afficher le contenu de l'onglet
    document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.remove('active');
    });
    document.getElementById(`tab-${tabName}`).classList.add('active');
}

// Fermer le modal
function closeEventModal() {
    document.getElementById('eventModal').style.display = 'none';
    selectedEvent = null;
    eventParticipants = [];
}

// Exporter la liste des participants (VERSION AVANCÉE)
function exportParticipants() {
    if (!selectedEvent || eventParticipants.length === 0) {
        showNotification('Aucun participant à exporter', 'error');
        return;
    }
    
    const event = selectedEvent;
    const date = new Date().toISOString().split('T')[0];
    const filename = `${event.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_participants_${date}.csv`;
    
    // Créer l'en-tête CSV détaillé
    let csvContent = "Nom,Téléphone,Numéro de ticket,Méthode de paiement,Téléphone de paiement,Montant,Date d'inscription,Date de validation,Validé par,Lien du ticket,Lien du reçu\n";
    
    // Ajouter les données
    eventParticipants.forEach(participant => {
        const row = [
            `"${participant.displayName || ''}"`,
            `"${participant.displayPhone || ''}"`,
            `"${participant.ticketNumber || ''}"`,
            `"${participant.displayMethod || ''}"`,
            `"${participant.paymentPhone || ''}"`,
            `"${formatPrice(participant.totalAmount || participant.ticketPrice)}"`,
            `"${formatDateTime(new Date(participant.orderDate))}"`,
            `"${formatDateTime(new Date(participant.validatedDate || participant.orderDate))}"`,
            `"${participant.validatedBy || 'Admin'}"`,
            `"${participant.ticketLink || ''}"`,
            `"${participant.receiptLink || ''}"`
        ].join(',');
        
        csvContent += row + '\n';
    });
    
    // Créer et télécharger le fichier
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    
    if (navigator.msSaveBlob) {
        // Pour IE
        navigator.msSaveBlob(blob, filename);
    } else {
        // Pour les autres navigateurs
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
    
    showNotification('Liste exportée avec succès', 'success');
}

// Afficher une notification
function showNotification(message, type = 'info') {
    // Supprimer les notifications existantes
    const existingNotifications = document.querySelectorAll('.partner-notification');
    existingNotifications.forEach(notif => notif.remove());
    
    // Créer l'élément de notification
    const notification = document.createElement('div');
    notification.className = `partner-notification notification-${type}`;
    notification.innerHTML = `
        <div class="notification-content">
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
            <span>${message}</span>
        </div>
    `;
    
    // Styles pour la notification
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#3b82f6'};
        color: white;
        padding: 15px 20px;
        border-radius: 10px;
        box-shadow: 0 10px 25px rgba(0,0,0,0.2);
        z-index: 10000;
        display: flex;
        align-items: center;
        gap: 10px;
        font-weight: 600;
        animation: slideInRight 0.3s ease-out;
        max-width: 350px;
    `;
    
    document.body.appendChild(notification);
    
    // Supprimer la notification après 3 secondes
    setTimeout(() => {
        notification.style.animation = 'slideOutRight 0.3s ease-out forwards';
        setTimeout(() => {
            if (notification.parentElement) {
                notification.parentElement.removeChild(notification);
            }
        }, 300);
    }, 3000);
}

// Afficher une erreur
function showError(message) {
    const eventsGrid = document.getElementById('eventsGrid');
    eventsGrid.innerHTML = `
        <div class="no-data-message">
            <i class="fas fa-exclamation-triangle"></i>
            <h4>Erreur de chargement</h4>
            <p>${message}</p>
            <button class="btn-view" onclick="loadPartnerEvents()" style="margin-top: 20px;">
                <i class="fas fa-redo"></i>
                Réessayer
            </button>
        </div>
    `;
}

// =============================================
// FONCTIONS UTILITAIRES
// =============================================

function getPaymentMethodName(method) {
    const methods = {
        'mtn': 'MTN Money',
        'orange': 'Orange Money',
        'moov': 'MOOV Money',
        'wave': 'Wave',
        'livraison': 'À la livraison',
        'flex': 'FLEX',
        'paypal': 'PayPal',
        'carte': 'Carte bancaire'
    };
    return methods[method] || method || 'Autre';
}

function getPaymentMethodIcon(method) {
    const icons = {
        'mtn': 'mobile-alt',
        'orange': 'mobile-alt',
        'moov': 'mobile-alt',
        'wave': 'money-bill-wave',
        'livraison': 'truck',
        'flex': 'star',
        'paypal': 'cc-paypal',
        'carte': 'credit-card'
    };
    return icons[method] || 'money-bill';
}

function formatPrice(price) {
    if (!price && price !== 0) return '0 F';
    
    if (typeof price === 'number') {
        return price.toLocaleString('fr-FR') + ' F';
    } else if (typeof price === 'string') {
        if (price.includes('F')) {
            return price;
        }
        const numericPrice = price.replace(/\D/g, '');
        return parseInt(numericPrice || 0).toLocaleString('fr-FR') + ' F';
    }
    return '0 F';
}

function formatEventDate(dateString) {
    if (!dateString) return '';
    
    try {
        const date = new Date(dateString);
        return date.toLocaleDateString('fr-FR', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    } catch (error) {
        return dateString;
    }
}

function formatDateTime(date) {
    if (!date) return '';
    
    try {
        return date.toLocaleString('fr-FR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch (error) {
        return '';
    }
}

function getUserInitial(name) {
    if (!name) return '?';
    return name.charAt(0).toUpperCase();
}

// Gestion des clics en dehors du modal
window.onclick = function(event) {
    const modal = document.getElementById('eventModal');
    if (event.target == modal) {
        closeEventModal();
    }
};

// Ajouter les styles CSS supplémentaires
const additionalStyles = document.createElement('style');
additionalStyles.textContent = `
    @keyframes shake {
        0%, 100% { transform: translateX(0); }
        10%, 30%, 50%, 70%, 90% { transform: translateX(-5px); }
        20%, 40%, 60%, 80% { transform: translateX(5px); }
    }
    
    @keyframes slideInRight {
        from {
            opacity: 0;
            transform: translateX(30px);
        }
        to {
            opacity: 1;
            transform: translateX(0);
        }
    }
    
    @keyframes slideOutRight {
        from {
            opacity: 1;
            transform: translateX(0);
        }
        to {
            opacity: 0;
            transform: translateX(30px);
        }
    }
    
    .event-vip-badge {
        position: absolute;
        top: 10px;
        right: 10px;
        background: linear-gradient(135deg, #FFD700 0%, #FFA500 100%);
        color: #000;
        padding: 5px 10px;
        border-radius: 20px;
        font-size: 0.8rem;
        font-weight: bold;
        display: flex;
        align-items: center;
        gap: 5px;
        box-shadow: 0 2px 5px rgba(0,0,0,0.2);
    }
    
    .participant-ticket-number {
        background: #e9ecef;
        color: #666;
        padding: 2px 8px;
        border-radius: 12px;
        font-size: 0.75rem;
        margin-left: 10px;
        font-weight: 600;
    }
    
    .participant-details {
        display: flex;
        flex-wrap: wrap;
        gap: 15px;
        margin-top: 8px;
    }
    
    .participant-detail-item {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 0.85rem;
        color: #666;
        background: #f8f9fa;
        padding: 4px 10px;
        border-radius: 6px;
    }
    
    .participant-links {
        display: flex;
        gap: 10px;
        margin-top: 10px;
    }
    
    .ticket-link, .receipt-link {
        padding: 5px 10px;
        background: #e3f2fd;
        color: #1565c0;
        text-decoration: none;
        border-radius: 6px;
        font-size: 0.8rem;
        display: flex;
        align-items: center;
        gap: 5px;
        transition: all 0.3s ease;
    }
    
    .ticket-link:hover, .receipt-link:hover {
        background: #bbdefb;
        transform: translateY(-2px);
    }
    
    .participant-meta {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 5px;
    }
    
    .status-badge {
        padding: 4px 10px;
        border-radius: 12px;
        font-size: 0.75rem;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 4px;
    }
    
    .status-accepted {
        background: #d1fae5;
        color: #065f46;
    }
    
    .method-details {
        display: flex;
        flex-direction: column;
    }
    
    .method-percentage {
        font-size: 0.8rem;
        color: #666;
        margin-top: 2px;
    }
    
    .partner-notification {
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
    }
`;
document.head.appendChild(additionalStyles);

// Écouteur temps réel pour les nouveaux tickets
db.collection('ticketOrders').onSnapshot(() => {
    console.log('🔄 Mise à jour temps réel des tickets');
    if (selectedEvent) {
        // Recharger les participants si un événement est ouvert
        getEventParticipants(selectedEvent.id).then(participants => {
            eventParticipants = participants;
            displayParticipants(participants);
        });
    }
    // Recharger les statistiques
    loadEventStats().then(() => {
        updateEventsDisplay();
        updateGlobalStats();
    });
});

// Écouteur temps réel pour les événements
db.collection('publications').onSnapshot(() => {
    console.log('🔄 Mise à jour temps réel des événements');
    loadPartnerEvents();
});