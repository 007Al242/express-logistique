const SUPABASE_URL = 'https://dylialdkomizfjwzhdwi.supabase.co';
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
const STATUT_LABELS = {
  commande_recue: 'Commande reçue',
  en_preparation: 'Préparation du colis',
  en_transit: "En cours d'acheminement",
  pret_livraison: 'Prêt à être livré',
  livre: 'Livré',
  en_attente: 'En attente'
};

function formatStatut(statut) {
  if (!statut) return 'En traitement';
  const key = String(statut).trim().toLowerCase();
  return STATUT_LABELS[key] || statut.replaceAll('_', ' ');
}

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

    const events = Array.isArray(data) ? data : (data ? [data] : []);

    if (events.length === 0) {
      box.innerHTML =
        '<strong>Colis introuvable : ' + escapeHTML(code) + '</strong><br>' +
        'Vérifiez votre numéro de suivi ou contactez notre équipe.';
      return;
    }

        const latest = events[0];
    const statut = formatStatut(latest.statut);
    const lieu = latest.lieu || '';
    const commentaire = latest.commentaire || '';
    const dateMaj = latest.date_evenement
      ? new Date(latest.date_evenement).toLocaleString('fr-FR')
      : '';

    const historyHtml = events
      .map((ev) => {
        const evDate = ev.date_evenement
          ? new Date(ev.date_evenement).toLocaleString('fr-FR')
          : '';
        return (
          '<li>' +
          '<strong>' + escapeHTML(formatStatut(ev.statut)) + '</strong>' +
          (ev.lieu ? ' — ' + escapeHTML(ev.lieu) : '') +
          (ev.commentaire ? '<br><span>' + escapeHTML(ev.commentaire) + '</span>' : '') +
          (evDate ? '<br><small>' + escapeHTML(evDate) + '</small>' : '') +
          '</li>'
        );
      })
      .join('');
    

    box.innerHTML =
      '<strong>Colis : ' + escapeHTML(code) + '</strong><br>' +
      'Statut actuel : <strong>' + escapeHTML(statut) + '</strong>' +
      (lieu ? '<br>Lieu : ' + escapeHTML(lieu) : '') +
      (commentaire ? '<br>Note : ' + escapeHTML(commentaire) : '') +
      (dateMaj ? '<br><small>Dernière mise à jour : ' + escapeHTML(dateMaj) + '</small>' : '') +
      (events.length > 1 ? '<ul class="track-history">' + historyHtml + '</ul>' : '');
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

//
function parseEstimatedWeight(rawWeight) {
  if (rawWeight === null || rawWeight === undefined) return null;
  const cleaned = String(rawWeight).replace(',', '.').trim();
  if (!cleaned || cleaned.toLowerCase().includes('non précisé')) return null;
  const match = cleaned.match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

const quoteForm = document.getElementById('quoteForm');
if (quoteForm) {
  quoteForm.addEventListener('submit', async function (e) {
    e.preventDefault();

    if (!sbClient) {
      showToast('Client Supabase non initialisé.');
      return;
    }

    const submitBtn = this.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    const typeDemande = document.getElementById('requestType')?.value || 'Achat';
    const detailsTexte = document.getElementById('details')?.value.trim() || '';

    const payload = {
      nom: document.getElementById('name')?.value.trim() || '',
      telephone: document.getElementById('phone')?.value.trim() || '',
      email: document.getElementById('email')?.value.trim() || null,
      origine: document.getElementById('origin')?.value.trim() || null,
      destination: document.getElementById('destination')?.value.trim() || '',
      service: document.getElementById('service')?.value || '',
      poids: parseEstimatedWeight(document.getElementById('weight')?.value),
      details: `[${typeDemande}] ${detailsTexte}`,
      statut: 'en_attente',
      client_id: null
    };

    try {
      const { error } = await sbClient
        .from('demandes_devis')
        .insert([payload]);

      if (error) {
        console.error('Erreur insertion devis:', error);
        showToast("Erreur lors de l'envoi de la demande.");
        return;
      }

      this.reset();
      const requestTypeInput = document.getElementById('requestType');
      if (requestTypeInput) requestTypeInput.value = 'Achat';
      showToast('Demande envoyée avec succès.');
    } catch (err) {
      console.error('Erreur inattendue devis:', err);
      showToast("Impossible d'envoyer la demande pour le moment.");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

