const SUPABASE_URL = 'https://dylialdkomizfjwzhdwi.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_qrDPGDhvKZgq8_U50CUmIw_gRRyhV7H';

const sbClient = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

function toggleMenu() {
  const n = document.getElementById('mobileNav');
  n.style.display = n.style.display === 'block' ? 'none' : 'block';
}

document.querySelectorAll('#mobileNav a').forEach(a => {
  a.addEventListener('click', () => {
    document.getElementById('mobileNav').style.display = 'none';
  });
});

function showToast(message) {
  const t = document.getElementById('toast');
  t.textContent = message;
  t.style.display = 'block';
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => {
    t.style.display = 'none';
  }, 4500);
}

function escapeHTML(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

// Suivi de colis via la fonction RPC suivre_colis
document.getElementById('trackForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  const code = document.getElementById('trackingCode').value.trim();
  const box = document.getElementById('trackResult');
  const btn = this.querySelector('button[type="submit"]');

  if (!code) return;

  box.style.display = 'block';
  box.innerHTML = 'Recherche en cours pour <strong>' + escapeHTML(code) + '</strong>...';
  if (btn) btn.disabled = true;

  try {
    if (!sbClient) throw new Error('Client Supabase non initialisé.');

    const { data, error } = await sbClient.rpc('suivre_colis', {
      p_numero: code
    });

    if (error) throw error;

    const colis = Array.isArray(data) ? data[0] : data;

    if (!colis) {
      box.innerHTML =
        '<strong>Colis introuvable : ' + escapeHTML(code) + '</strong><br>' +
        'Vérifiez votre numéro de suivi ou contactez notre équipe.';
      return;
    }

    const statut = colis.statut || colis.etat || 'En traitement';
    const etape = colis.etape_actuelle || colis.localisation || colis.position || '';
    const maj = colis.updated_at || colis.date_maj || colis.created_at || '';

    box.innerHTML =
      '<strong>Colis : ' + escapeHTML(colis.numero_suivi || colis.code || code) + '</strong><br>' +
      'Statut : <strong>' + escapeHTML(statut) + '</strong>' +
      (etape ? '<br>Étape / Position : ' + escapeHTML(etape) : '') +
      (maj ? '<br><small>Dernière mise à jour : ' + escapeHTML(maj) + '</small>' : '');
  } catch (err) {
    console.error('Erreur suivi_colis :', err);
    box.innerHTML =
      '<strong>Erreur lors de la recherche</strong><br>' +
      'Impossible de récupérer les informations de suivi pour le moment.';
    showToast('Erreur lors de la recherche du colis.');
  } finally {
    if (btn) btn.disabled = false;
  }
});

// Onglets du formulaire de devis
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const labels = {
      achat: 'Achat',
      envoi: 'Envoi colis',
      transport: 'Transport',
      autre: 'Autre demande'
    };
    document.getElementById('requestType').value = labels[tab.dataset.kind] || 'Achat';
  });
});

// Insertion des demandes de devis dans la table demandes_devis
document.getElementById('quoteForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  const btn = this.querySelector('button[type="submit"]');

  const payload = {
    type_demande: document.getElementById('requestType').value,
    nom_complet: document.getElementById('name').value.trim(),
    telephone: document.getElementById('phone').value.trim(),
    email: document.getElementById('email').value.trim() || null,
    origine: document.getElementById('origin').value.trim() || null,
    destination: document.getElementById('destination').value.trim(),
    mode_expedition: document.getElementById('service').value,
    poids_estime: document.getElementById('weight').value,
    details: document.getElementById('details').value.trim(),
    statut: 'en_attente',
    client_id: null
  };

  if (btn) btn.disabled = true;

  try {
    if (!sbClient) throw new Error('Client Supabase non initialisé.');

    const { error } = await sbClient
      .from('demandes_devis')
      .insert([payload]);

    if (error) throw error;

    this.reset();
    document.querySelectorAll('.tab').forEach((t, idx) => {
      t.classList.toggle('active', idx === 0);
    });
    document.getElementById('requestType').value = 'Achat';

    showToast('Votre demande de devis a bien été enregistrée.');
  } catch (err) {
    console.error('Erreur insertion demandes_devis :', err);
    showToast('Impossible d’envoyer la demande. Vérifiez vos champs ou réessayez.');
  } finally {
    if (btn) btn.disabled = false;
  }
});
    
