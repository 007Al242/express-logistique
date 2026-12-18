const SUPABASE_URL = 'https://dylialdkomizfjwzhdwi.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_qrDPGDhvKZgq8_U50CUmIw_gRRyhV7H';

const sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const STATUT_LABELS = {
  commande_recue: 'Commande reçue',
  en_preparation: 'Préparation du colis',
  en_transit: "En cours d'acheminement",
  pret_livraison: 'Prêt à être livré',
  livre: 'Livré',
  en_attente: 'En attente'
};

const formatStatut = (s) =>
  !s ? 'En traitement' : (STATUT_LABELS[String(s).trim().toLowerCase()] || String(s).replaceAll('_', ' '));

const escapeHTML = (str) =>
  String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

let toastTimer = null;
function showToast(msg, type = 'ok') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast ' + type;
  el.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = 'none'; }, 3500);
}

const loginCard = document.getElementById('loginCard');
const dashCard = document.getElementById('dashCard');
const logoutBtn = document.getElementById('logoutBtn');
const adminUserLabel = document.getElementById('adminUserLabel');

async function refreshUI() {
  const { data: { session } } = await sbClient.auth.getSession();
  const ok = Boolean(session);
  loginCard.style.display = ok ? 'none' : 'block';
  dashCard.style.display = ok ? 'block' : 'none';
  logoutBtn.style.display = ok ? 'inline-block' : 'none';
  adminUserLabel.textContent = ok ? session.user.email : '';
  if (ok) await Promise.all([loadExpeditions(), loadQuotes()]);
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('adminEmail').value.trim();
  const password = document.getElementById('adminPassword').value;
  const { error } = await sbClient.auth.signInWithPassword({ email, password });
  if (error) return showToast('Connexion refusée : ' + error.message, 'err');
  showToast('Connecté.');
  await refreshUI();
});

logoutBtn.addEventListener('click', async () => {
  await sbClient.auth.signOut();
  showToast('Déconnecté.');
  await refreshUI();
});

async function loadExpeditions() {
  const { data, error } = await sbClient
    .from('expeditions')
    .select('id, numero_suivi, origine, destination, service, statut')
    .order('id', { ascending: false })
    .limit(40);

  const tbody = document.getElementById('expeditionsBody');
  if (error) {
    tbody.innerHTML = '<tr><td colspan="6">Erreur.</td></tr>';
    return showToast(error.message, 'err');
  }

  tbody.innerHTML = (data || []).length
    ? data.map((exp) => `
      <tr>
        <td>#${exp.id}</td>
        <td><strong>${escapeHTML(exp.numero_suivi)}</strong></td>
        <td>${escapeHTML(exp.origine)} → ${escapeHTML(exp.destination)}</td>
        <td>${escapeHTML(exp.service)}</td>
        <td><span class="status-pill">${escapeHTML(formatStatut(exp.statut))}</span></td>
        <td><button type="button" class="btn-ghost btn-sm" onclick="selectExp(${exp.id},'${escapeHTML(exp.statut)}')">Maj suivi</button></td>
      </tr>
    `).join('')
    : '<tr><td colspan="6" class="muted">Aucune expédition.</td></tr>';
}

window.selectExp = (id, statut) => {
  document.getElementById('evExpId').value = id;
  const sel = document.getElementById('evStatut');
  if ([...sel.options].some((o) => o.value === statut)) sel.value = statut;
  document.getElementById('evLieu').focus();
  showToast('Expédition #' + id + ' sélectionnée.');
};

async function loadQuotes() {
  const { data, error } = await sbClient
    .from('demandes_devis')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(40);

  const tbody = document.getElementById('quotesBody');
  if (error) {
    tbody.innerHTML = '<tr><td colspan="5">Erreur.</td></tr>';
    return showToast(error.message, 'err');
  }

  tbody.innerHTML = (data || []).length
    ? data.map((q) => `
      <tr>
        <td>${escapeHTML(q.created_at ? new Date(q.created_at).toLocaleDateString('fr-FR') : '')}</td>
        <td>${escapeHTML(q.nom || q.client || q.telephone || q.email || '-')}</td>
        <td>${escapeHTML((q.origine || '') + ' → ' + (q.destination || ''))}</td>
        <td>${escapeHTML(q.service || '-')}</td>
        <td>${escapeHTML(String(q.description || q.message || q.poids || ''))}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="5" class="muted">Aucune demande.</td></tr>';
}

document.getElementById('createExpForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    numero_suivi: document.getElementById('expNumero').value.trim(),
    origine: document.getElementById('expOrigine').value.trim(),
    destination: document.getElementById('expDestination').value.trim(),
    service: document.getElementById('expService').value.trim(),
    poids: Number(document.getElementById('expPoids').value) || null,
    statut: document.getElementById('expStatut').value
  };

  const { data, error } = await sbClient
    .from('expeditions')
    .insert(payload)
    .select('id, numero_suivi, statut')
    .single();

  if (error) return showToast('Création impossible : ' + error.message, 'err');

  await sbClient.from('suivi_expeditions').insert({
    expedition_id: data.id,
    statut: data.statut,
    lieu: payload.origine,
    commentaire: 'Expédition enregistrée',
    date_evenement: new Date().toISOString()
  });

  showToast('Expédition #' + data.id + ' créée.');
  e.target.reset();
  await loadExpeditions();
});

document.getElementById('addEventForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const expeditionId = Number(document.getElementById('evExpId').value);
  const statut = document.getElementById('evStatut').value;
  const lieu = document.getElementById('evLieu').value.trim();
  const commentaire = document.getElementById('evCommentaire').value.trim();

  const { error: evErr } = await sbClient.from('suivi_expeditions').insert({
    expedition_id: expeditionId,
    statut,
    lieu,
    commentaire,
    date_evenement: new Date().toISOString()
  });
  if (evErr) return showToast('Erreur étape : ' + evErr.message, 'err');

  const { error: upErr } = await sbClient.from('expeditions').update({ statut }).eq('id', expeditionId);
  if (upErr) return showToast('Erreur statut : ' + upErr.message, 'err');

  showToast('Suivi mis à jour.');
  e.target.reset();
  await loadExpeditions();
});

document.getElementById('refreshExpBtn').addEventListener('click', loadExpeditions);
document.getElementById('refreshQuotesBtn').addEventListener('click', loadQuotes);

sbClient.auth.onAuthStateChange((_ev, session) => {
  if (!session) refreshUI();
});

refreshUI();
