'use strict';
/* Wattson, le chat expert en véhicules électriques.
   - dessiné en SVG paramétrable (pelage, yeux, accessoires), debout sur ses pattes arrière
   - humeurs (normal, content, en charge, inquiet, endormi, amoureux, cool, surpris) et poses
   - ses yeux suivent la souris ; une bulle montre ce qu'il dit ; quelques petits secrets
   Le dessin est une fonction pure (Wattson.svg) : on l'utilise pour la mascotte, le logo, l'atelier et les icônes. */
const Wattson = (() => {
  /* ---------- choix proposés dans l'atelier ---------- */
  const FUR = {gris: '#8e98a6', noir: '#3b4048', roux: '#e8994a', blanc: '#f2f1ee', creme: '#ecd6b0', chocolat: '#80553f', bleu: '#6f9bd1'};
  const EYES = {vert: '#3fd488', ambre: '#f2b134', bleu: '#4aa8ff', violet: '#a98bff', rose: '#ff7eb6'};
  const COLLAR = {electrique: '#3ee6a0', ambre: '#ffb224', rose: '#ff6fa5', bleu: '#5ac8ff', rouge: '#ff5c6c'};
  const LABELS = {
    fur: {gris: 'Gris', noir: 'Noir', roux: 'Roux', blanc: 'Blanc', creme: 'Crème', chocolat: 'Chocolat', bleu: 'Bleu russe'},
    eyes: {vert: 'Vert', ambre: 'Ambre', bleu: 'Bleu', violet: 'Violet', rose: 'Rose'},
    collar: {electrique: 'Électrique', ambre: 'Ambre', rose: 'Rose', bleu: 'Bleu', rouge: 'Rouge'},
    pattern: {uni: 'Uni', tigre: 'Tigré', chaussettes: 'Chaussettes', smoking: 'Smoking'},
    glasses: {expert: 'Expert', soleil: 'Soleil', aucune: 'Aucune'},
    hat: {aucun: 'Aucun', casque: 'Casque', casquette: 'Casquette', bonnet: 'Bonnet', couronne: 'Couronne'},
    tone: {jovial: 'Jovial', expert: 'Expert', sobre: 'Sobre'},
  };
  const DEFAULTS = {name: 'Wattson', fur: 'gris', pattern: 'uni', eyes: 'vert', glasses: 'expert', hat: 'aucun', collar: 'electrique', tone: 'jovial', dock: true};

  let opts = {...DEFAULTS};
  const esc = t => String(t).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (h, t, k) => '#' + hex(h).map((c, i) => Math.round(c + (hex(t)[i] - c) * k).toString(16).padStart(2, '0')).join('');

  /* ---------- dessin ---------- */
  function svg(o = opts, c = {}) {
    const {view = 'full', mood = 'normal', pose = 'hip', plugged = false, charging = false, scarf = false, sun = false, id = 'w' + Math.random().toString(36).slice(2, 7)} = c;
    const fur = FUR[o.fur] || FUR.gris, shade = mix(fur, '#000000', .2), line = mix(fur, '#000000', .42), light = mix(fur, '#ffffff', .38);
    const eye = EYES[o.eyes] || EYES.vert, col = COLLAR[o.collar] || COLLAR.electrique, ear = '#f2a3b6';
    const white = o.pattern === 'smoking' || o.pattern === 'chaussettes' ? '#f6f6f3' : light;
    const feet = o.pattern === 'chaussettes' || o.pattern === 'smoking' ? '#f6f6f3' : fur;
    const belly = o.pattern === 'smoking' ? '#f6f6f3' : light;
    const stripe = (d, w = 4) => `<path d="${d}" fill="none" stroke="${shade}" stroke-width="${w}" stroke-linecap="round"/>`;
    const tabby = o.pattern === 'tigre';
    const glasses = sun || o.glasses === 'soleil' ? 'soleil' : o.glasses;
    const viewBox = view === 'head' ? '36 4 156 156' : '0 0 240 340';
    const fx = x => 228 - x;   // mirror around the face axis (x = 114)

    const eyeAt = (cx, cy, k) => `
      <g class="wt-eye" style="transform-origin:${cx}px ${cy}px">
        <ellipse cx="${cx}" cy="${cy}" rx="13.5" ry="15.5" fill="#fff" stroke="${line}" stroke-width="1.6"/>
        <g class="wt-pupil"><circle cx="${cx}" cy="${cy + 1}" r="10.5" fill="${eye}"/><ellipse cx="${cx}" cy="${cy + 1}" rx="5" ry="9" fill="#1a2028"/>
          <circle cx="${cx + 3.4}" cy="${cy - 4}" r="3.4" fill="#fff"/><circle cx="${cx - 3}" cy="${cy + 5}" r="1.6" fill="#fff" opacity=".85"/></g>
      </g>`;
    const ex = [91, 137], ey = 94;

    const eyes = `
      <g data-e="open">${eyeAt(ex[0], ey)}${eyeAt(ex[1], ey)}</g>
      <g data-e="wide">${[ex[0], ex[1]].map(x => `<ellipse cx="${x}" cy="${ey}" rx="15" ry="17.5" fill="#fff" stroke="${line}" stroke-width="1.6"/><circle cx="${x}" cy="${ey}" r="5.5" fill="#1a2028"/><circle cx="${x + 2}" cy="${ey - 2}" r="2" fill="#fff"/>`).join('')}</g>
      <g data-e="happy" fill="none" stroke="#1a2028" stroke-width="4.2" stroke-linecap="round"><path d="M78,98 q13,-17 26,0"/><path d="M124,98 q13,-17 26,0"/></g>
      <g data-e="closed" fill="none" stroke="#1a2028" stroke-width="3.6" stroke-linecap="round"><path d="M78,95 q13,10 26,0"/><path d="M124,95 q13,10 26,0"/></g>
      <g data-e="heart">${[ex[0], ex[1]].map(x => `<path class="wt-heart" style="transform-origin:${x}px ${ey}px" d="M${x},${ey + 12} C${x - 20},${ey - 2} ${x - 10},${ey - 18} ${x},${ey - 6} C${x + 10},${ey - 18} ${x + 20},${ey - 2} ${x},${ey + 12}z" fill="#ff5c8a"/>`).join('')}</g>`;

    const mouths = `
      <g data-m="smile" fill="none" stroke="#1a2028" stroke-width="2.6" stroke-linecap="round"><path d="M114,116 v4"/><path d="M114,120 q-8,9 -17,2"/><path d="M114,120 q8,9 17,2"/></g>
      <g data-m="grin"><path d="M98,118 q16,26 32,0 z" fill="#2a1a22" stroke="#1a2028" stroke-width="2.4" stroke-linejoin="round"/><path d="M104,128 q10,-9 20,0 q-10,8 -20,0z" fill="#ff7b9a"/></g>
      <g data-m="flat" fill="none" stroke="#1a2028" stroke-width="2.6" stroke-linecap="round"><path d="M114,116 v4"/><path d="M100,126 q7,-5 14,0 q7,5 14,0"/></g>
      <g data-m="o"><ellipse cx="114" cy="126" rx="5.5" ry="7" fill="#2a1a22" stroke="#1a2028" stroke-width="2"/></g>
      <g data-m="smirk" fill="none" stroke="#1a2028" stroke-width="2.6" stroke-linecap="round"><path d="M114,116 v4"/><path d="M114,120 q8,10 20,-1"/><path d="M114,120 q-5,5 -13,3"/></g>`;

    const g = glasses === 'expert' ? `
      <g class="wt-glasses"><circle cx="${ex[0]}" cy="${ey}" r="19.5" fill="#9fd8ff" fill-opacity=".14" stroke="#2b3440" stroke-width="3.4"/><circle cx="${ex[1]}" cy="${ey}" r="19.5" fill="#9fd8ff" fill-opacity=".14" stroke="#2b3440" stroke-width="3.4"/>
        <path d="M110.5,92 q3.5,-5 7,0" fill="none" stroke="#2b3440" stroke-width="3.2" stroke-linecap="round"/><path d="M72,90 L60,84M156,90 L168,84" stroke="#2b3440" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M78,84 q5,-5 11,-4M124,84 q5,-5 11,-4" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.6" stroke-linecap="round"/></g>` :
      glasses === 'soleil' ? `
      <g class="wt-glasses"><path d="M68,84 h44 v10 a22,17 0 0 1 -44,0z" fill="#10151b" stroke="#10151b" stroke-width="3" stroke-linejoin="round"/><path d="M116,84 h44 v10 a22,17 0 0 1 -44,0z" fill="#10151b" stroke="#10151b" stroke-width="3" stroke-linejoin="round"/>
        <path d="M112,86 h4" stroke="#10151b" stroke-width="4"/><path d="M68,86 L58,82M160,86 L170,82" stroke="#10151b" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M76,90 l9,-4M124,90 l9,-4" stroke="#7fd0ff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/></g>` : '';

    const hat = ({
      casque: `<path d="M80,60 Q114,6 148,60z" fill="#ffc531" stroke="#c28a00" stroke-width="2.6" stroke-linejoin="round"/><path d="M70,61 H158" stroke="#c28a00" stroke-width="7" stroke-linecap="round"/><path d="M70,61 H158" stroke="#ffc531" stroke-width="3.6" stroke-linecap="round"/><path d="M114,18 v36" stroke="#c28a00" stroke-width="2.4"/><circle cx="114" cy="40" r="6" fill="#fff" opacity=".9"/><path d="M116,34 l-4,7 h4 l-2,5 5,-8 h-4z" fill="#ffb224"/>`,
      casquette: `<path d="M84,60 Q114,16 144,60z" fill="#3a82f6" stroke="#2457b5" stroke-width="2.6" stroke-linejoin="round"/><path d="M130,58 q30,-4 36,6 q-20,4 -38,0z" fill="#2457b5"/><circle cx="114" cy="22" r="4" fill="#2457b5"/><path d="M116,34 l-5,8 h5 l-2,6 7,-9 h-5z" fill="#fff"/>`,
      bonnet: `<path d="M82,60 Q114,14 146,60z" fill="#ff6f8e" stroke="#c63c5f" stroke-width="2.6" stroke-linejoin="round"/><path d="M80,58 Q114,70 148,58 v-8 Q114,62 80,50z" fill="#ffd1dc" stroke="#c63c5f" stroke-width="2.2" stroke-linejoin="round"/><circle cx="114" cy="16" r="9" fill="#ffd1dc" stroke="#c63c5f" stroke-width="2.2"/>`,
      couronne: `<path d="M92,56 L94,30 L104,42 L114,24 L124,42 L134,30 L136,56z" fill="#ffd34d" stroke="#c28a00" stroke-width="2.6" stroke-linejoin="round"/><circle cx="114" cy="40" r="3.6" fill="#ff5c6c"/><circle cx="99" cy="48" r="2.4" fill="#5ac8ff"/><circle cx="129" cy="48" r="2.4" fill="#5ac8ff"/>`,
    })[o.hat] || '';

    const scarfSvg = scarf ? `<g class="wt-scarf"><path d="M72,146 Q114,170 156,146 L158,160 Q114,186 70,160z" fill="#ff6a4d" stroke="#c23c25" stroke-width="2.2" stroke-linejoin="round"/><path d="M92,158 l4,10M110,164 l3,10M128,164 l-1,10M146,158 l-4,10" stroke="#c23c25" stroke-width="2"/><path d="M140,166 l12,34 -17,3 -3,-30z" fill="#ff6a4d" stroke="#c23c25" stroke-width="2.2" stroke-linejoin="round"/></g>` : '';

    const plug = `<g class="wt-plug" transform="translate(184,150) rotate(-12)"><rect x="-9" y="-12" width="18" height="16" rx="4" fill="#3a434d" stroke="#1d242b" stroke-width="2"/><path d="M-4,-12 v-8 M4,-12 v-8" stroke="#c7ced6" stroke-width="3.6" stroke-linecap="round"/><path d="M1,-9 l-4,6 h4 l-1.6,5 5,-7 h-4z" fill="#3ee6a0" class="wt-plug-bolt"/></g>`;
    const tailTip = plugged ? plug : `<circle cx="188" cy="168" r="9.5" fill="${o.pattern === 'chaussettes' || o.pattern === 'smoking' ? '#f6f6f3' : fur}" stroke="${shade}" stroke-width="2.4"/>`;

    const head = `
      <g class="wt-headg" data-hit="head" style="transform-origin:114px 146px">
        <path d="M64,74 L60,20 L106,52z" fill="${fur}" stroke="${shade}" stroke-width="3" stroke-linejoin="round"/><path d="M70,66 L68,34 L94,52z" fill="${ear}"/>
        <path d="M164,74 L168,20 L122,52z" fill="${fur}" stroke="${shade}" stroke-width="3" stroke-linejoin="round" class="wt-ear-r" style="transform-origin:150px 60px"/><path d="M158,66 L160,34 L134,52z" fill="${ear}" class="wt-ear-r" style="transform-origin:150px 60px"/>
        <ellipse cx="114" cy="96" rx="60" ry="50" fill="${fur}" stroke="${shade}" stroke-width="3"/>
        <circle cx="62" cy="110" r="17" fill="${fur}"/><circle cx="166" cy="110" r="17" fill="${fur}"/>
        ${tabby ? stripe('M104,50 v13') + stripe('M114,46 v17') + stripe('M124,50 v13') + stripe('M58,98 h12') + stripe('M60,108 h11') + stripe('M170,98 h-12') + stripe('M168,108 h-11') : ''}
        <ellipse cx="114" cy="118" rx="29" ry="20" fill="${white}"/>
        <g class="wt-blush" fill="#ff7fa0" opacity=".38"><circle cx="76" cy="116" r="8"/><circle cx="152" cy="116" r="8"/></g>
        <g class="wt-brows" fill="none" stroke="${line}" stroke-width="3.4" stroke-linecap="round"><path d="M80,72 l20,-6"/><path d="M148,72 l-20,-6"/></g>
        ${eyes}
        <path d="M107,108 q7,-5 14,0 q-1,7 -7,8 q-6,-1 -7,-8z" fill="#f08aa4" stroke="#c75f7d" stroke-width="1.6" stroke-linejoin="round"/>
        ${mouths}
        <g stroke="${mix(fur, '#ffffff', .65)}" stroke-width="1.8" stroke-linecap="round" opacity=".85" class="wt-whiskers">
          <path d="M86,118 L46,108M86,123 L44,124M88,128 L52,140"/><path d="M${fx(86)},118 L${fx(46)},108M${fx(86)},123 L${fx(44)},124M${fx(88)},128 L${fx(52)},140"/></g>
        ${g}${hat}
      </g>`;

    const body = `
      <g class="wt-legs">
        <path d="M94,258 C92,282 90,300 88,318" fill="none" stroke="${shade}" stroke-width="31" stroke-linecap="round"/><path d="M94,258 C92,282 90,300 88,318" fill="none" stroke="${fur}" stroke-width="26" stroke-linecap="round"/>
        <path d="M134,258 C136,282 138,300 140,318" fill="none" stroke="${shade}" stroke-width="31" stroke-linecap="round"/><path d="M134,258 C136,282 138,300 140,318" fill="none" stroke="${fur}" stroke-width="26" stroke-linecap="round"/>
        <ellipse cx="86" cy="324" rx="24" ry="11" fill="${feet}" stroke="${shade}" stroke-width="2.6"/><ellipse cx="142" cy="324" rx="24" ry="11" fill="${feet}" stroke="${shade}" stroke-width="2.6"/>
        <path d="M76,326 v-5M86,328 v-6M96,326 v-5M132,326 v-5M142,328 v-6M152,326 v-5" stroke="${shade}" stroke-width="2" stroke-linecap="round"/>
      </g>
      <g data-hit="belly">
        <path d="M66,172 C60,214 66,266 114,270 C162,266 168,214 162,172 C158,142 70,142 66,172 Z" fill="${fur}" stroke="${shade}" stroke-width="3"/>
        <ellipse cx="114" cy="214" rx="31" ry="42" fill="${belly}"/>
        ${tabby ? stripe('M70,196 h12') + stripe('M72,214 h11') + stripe('M158,196 h-12') + stripe('M156,214 h-11') : ''}
        <path d="M80,148 Q114,166 148,148" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round"/><path d="M80,148 Q114,166 148,148" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="3" stroke-linecap="round"/>
        <g class="wt-tag"><circle cx="114" cy="163" r="11" fill="#ffd34d" stroke="#c28a00" stroke-width="2"/><path d="M116,156 l-6,9 h5 l-2,6 8,-10 h-5z" fill="#2b3440"/></g>
        ${scarfSvg}
      </g>`;
    const arm = (side, sx) => `<g class="wt-arm wt-arm-${side}" ${side === 'r' ? 'data-hit="paw"' : ''} style="transform-origin:${sx}px 178px">
        <path d="M${sx},178 C${sx + (side === 'l' ? -10 : 10)},200 ${sx + (side === 'l' ? -10 : 10)},224 ${sx + (side === 'l' ? -6 : 6)},244" fill="none" stroke="${shade}" stroke-width="23" stroke-linecap="round"/>
        <path d="M${sx},178 C${sx + (side === 'l' ? -10 : 10)},200 ${sx + (side === 'l' ? -10 : 10)},224 ${sx + (side === 'l' ? -6 : 6)},244" fill="none" stroke="${fur}" stroke-width="18" stroke-linecap="round"/>
        <circle cx="${sx + (side === 'l' ? -6 : 6)}" cy="247" r="12.5" fill="${feet === fur ? fur : '#f6f6f3'}" stroke="${shade}" stroke-width="2.4"/><path d="M${sx + (side === 'l' ? -9 : 3)},249 v5M${sx + (side === 'l' ? -3 : 9)},249 v5" stroke="${shade}" stroke-width="1.8" stroke-linecap="round"/></g>`;
    const tail = `<g class="wt-tail" data-hit="tail" style="transform-origin:150px 262px">
        <path d="M150,262 C206,262 214,206 190,170" fill="none" stroke="${shade}" stroke-width="21" stroke-linecap="round"/><path d="M150,262 C206,262 214,206 190,170" fill="none" stroke="${fur}" stroke-width="16" stroke-linecap="round"/>
        ${tabby ? stripe('M178,252 q8,-8 14,-2', 5) + stripe('M196,226 q8,-4 12,4', 5) + stripe('M196,198 q8,0 10,8', 5) : ''}${tailTip}</g>`;
    const extras = `
      <g class="wt-sparks"><path d="M52,52 l-7,12 h6 l-3,10 11,-15 h-7z" fill="#ffd34d"/><path d="M176,44 l-7,12 h6 l-3,10 11,-15 h-7z" fill="#ffd34d" style="animation-delay:.35s"/></g>
      <path class="wt-sweat" d="M178,70 q7,12 0,17 q-7,-5 0,-17z" fill="#7fd0ff" stroke="#3a9bd6" stroke-width="1.6"/>
      <g class="wt-zzz" fill="${mix(fur, '#ffffff', .5)}" font-weight="800" font-family="Segoe UI,system-ui,sans-serif"><text x="168" y="40" font-size="20">z</text><text x="182" y="22" font-size="15" style="animation-delay:.6s">z</text><text x="192" y="8" font-size="11" style="animation-delay:1.2s">z</text></g>`;

    return `<svg class="wt-svg m-${mood} p-${pose}${plugged ? ' plugged' : ''}${charging ? ' charging' : ''}${view === 'head' ? ' head-only' : ''}" viewBox="${viewBox}" role="img" aria-label="${view === 'head' ? 'Wattson' : `${esc(o.name || 'Wattson')}, le chat expert en véhicules électriques`}" data-id="${id}">
      <ellipse class="wt-shadow" cx="114" cy="334" rx="76" ry="7" fill="#000" opacity=".28"/>
      <g class="wt-all">${tail}${body}${arm('l', 74)}${arm('r', 154)}${head}${extras}</g></svg>`;
  }

  /* ---------- paroles ---------- */
  const SAY = {
    jovial: {
      hello: ['Salut ! Moi c\'est {n}, ton chat expert en électrons ⚡', 'Coucou ! J\'ai gardé un œil sur ta batterie 👀', 'Miaou ! Prêt à parler kilowatts ?'],
      pet: ['Rrrrronron… 😻', 'Oh oui, juste là, derrière l\'oreille…', 'Je ronronne à 50 Hz, comme le secteur.', 'Mmmh… meilleur que 135 kW en continu !'],
      belly: ['Hé ! Pas le ventre, c\'est ma zone sensible 😾', 'Attention, patte de velours… avec des griffes !', 'Piège ! 🪤 Tu viens de perdre un point de confiance.'],
      tail: ['Aïe ma queue ! Elle est branchée sur le secteur, tu sais.', 'Ma queue, c\'est ma prise de terre ! ⚡', 'Zzzt ! Tu m\'as fait court-circuiter.'],
      paw: ['Tope là ! ✋', 'High five ! 🐾 Tu as la main électrique.', 'Eh, on se serre la patte ? Pro, comme un pro.'],
      calm: ['Hé, doucement… j\'ai le poil qui crépite ⚡', 'Tu cherches mes points sensibles ?'],
      zoom: ['ZOOMIES ! 💨 Je cours plus vite qu\'une charge à 350 kW !'],
      idle: ['Le saviez-vous ? Charger entre 20 et 80 % ménage la batterie 🔋', 'Un chat qui préchauffe est un chat qui ne caille pas 🧣', 'Pneus bien gonflés = plus d\'autonomie. Sérieux, vérifie-les !', 'Je ne suis pas fan des chiens, mais je suis fan des watts.', 'Branchée la nuit, chargée au matin : le rêve du chat paresseux 😴', 'Au freinage, la voiture récupère de l\'énergie. Moi, je récupère des croquettes.', 'Le froid peut faire fondre l\'autonomie. Préchauffer branché aide beaucoup ❄️', 'Si tu me cherches : je suis sur le capot, au chaud.'],
      action: ['Commande envoyée ! Je surveille ça de près 🧐', 'C\'est parti ! J\'en prends bonne note 📝', 'Dit, fait. Je garde un œil sur la voiture.'],
      error: ['Aïe, ça n\'a pas marché 😿 Regarde le journal avec moi ?', 'Hmm, la voiture fait la sourde oreille. On réessaie ?'],
      session: ['Branchée ! Je sens les électrons arriver ⚡', 'Hop, la charge démarre. Je prépare le popcorn 🍿'],
      wake: ['Hein ? Je ne dormais pas ! Je… réfléchissais aux électrons.', 'Mrrr… ah, te revoilà ! Rien de neuf, sauf mes rêves de poisson.'],
      sleep: ['Zzz… je recharge mes propres batteries… 💤'],
      night: ['Il est tard… la voiture dort, et toi ? 🌙', 'Les chats veillent la nuit, mais toi, tu devrais dormir !'],
      meow: ['Miaou ! 😺', 'Miaaaou ? C\'est la bonne langue, je comprends tout.'],
      laser: ['Le point rouge… je l\'attrape… je l\'attrape… 🔴', 'Non mais je ne cours pas après, je l\'étudie. Scientifiquement.'],
      laserOff: ['Il a disparu ! Un grand mystère de la physique.'],
      turbo: ['MODE TURBO ⚡ Wattson passe en cinquième vitesse !'],
      party: ['Objectif atteint ! 🎉 Je mérite un poisson.', 'Bravo ! Charge terminée, ronron de victoire 😸'],
      saved: ['Oh, quel look ! Je me sens comme un chat neuf 😸', 'C\'est enregistré ! Je me trouve très beau, merci.'],
      name: ['Appelle-moi {n}. Et n\'oublie pas les croquettes.'],
    },
    expert: {
      hello: ['{n}, assistant VE. Charge, climat, position : tout est suivi.'],
      idle: ['Conseil : une charge à 80 % suffit pour la plupart des trajets quotidiens.', 'Préchauffer branché évite de consommer la batterie pour chauffer.', 'Les charges rapides répétées vieillissent plus la batterie que l\'AC lente.', 'À froid, l\'autonomie baisse : compte une marge supplémentaire.', 'La régénération récupère de l\'énergie à la décélération.'],
      action: ['Commande transmise.', 'Requête envoyée au véhicule.'],
      error: ['Échec de la commande. Consulte le journal.'],
      session: ['Session de charge démarrée.'],
      pet: ['Contact détecté. Ronronnement en cours.'], belly: ['Zone non autorisée.'], tail: ['Câble sensible. Merci de ne pas tirer.'], paw: ['Poignée de patte enregistrée.'],
    },
    sobre: {
      hello: ['{n}.'], idle: ['…'], action: ['OK.'], error: ['Erreur.'], session: ['Charge démarrée.'], pet: ['Mrr.'], belly: ['Non.'], tail: ['Aïe.'], paw: ['Tope.'],
    },
  };
  const pool = cat => (SAY[opts.tone] && SAY[opts.tone][cat]) || SAY.jovial[cat];
  const line = cat => rnd(pool(cat)).replace(/\{n\}/g, opts.name || 'Wattson');

  function moodText(c) {
    const f0 = v => (v == null || isNaN(v) ? '—' : v.toFixed(0)), f1 = v => (v == null || isNaN(v) ? '—' : v.toFixed(1));
    const hm = m => `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, '0')}`;
    const t = opts.tone;
    if (t === 'expert') {
      if (c.charging) return `${c.ctype || 'Charge'} ${f1(c.power)} kW · ${f0(c.soc)} → ${c.target ?? 100} %${c.remaining_min != null ? ` · reste ${hm(c.remaining_min)}` : ''}`;
      return `${f0(c.soc)} % · ${f0(c.range_km)} km d'autonomie${c.climOn ? ' · préchauffage actif' : ''}`;
    }
    if (t === 'sobre') return c.charging ? `En charge, ${f0(c.soc)} %.` : `${f0(c.soc)} %, ${f0(c.range_km)} km.`;
    let m;
    if (c.charging) m = c.remaining_min != null && c.remaining_min <= 30 ? `Presque ! Encore ${hm(c.remaining_min)} avant ${c.target ?? 100} % ☕` : `Ta voiture fait le plein d'électrons ⚡ ${f1(c.power)} kW`;
    else if (c.state === 'CONNECT_CABLE') m = `Pas branchée pour le moment, mais ${f0(c.range_km)} km d'autonomie 🌿`;
    else if (['CHARGING_ERROR', 'ERROR'].includes(c.state)) m = 'Aïe, la charge a un souci 😬 Jette un œil au journal.';
    else if (c.target && c.soc >= c.target - .5) m = `Batterie à ${f0(c.soc)} % : objectif atteint ! 🎉`;
    else m = `Branchée et prête à charger 🔌 (${f0(c.soc)} %)`;
    return c.climOn ? m + ' · Préchauffage en cours 🔥' : m;
  }

  /* ---------- état de la mascotte ---------- */
  const S = {base: 'normal', override: null, plugged: false, charging: false, scarf: false, sun: false, pose: 'hip', dflt: '', typing: 0, hold: 0, tab: 'charge'};
  const effMood = () => S.override || S.base;
  const poseFor = m => (m === 'happy' || m === 'love' ? 'cheer' : m === 'sleepy' ? 'rest' : 'hip');

  function mount(el, c = {}) { el.innerHTML = svg(opts, {mood: effMood(), pose: S.pose, plugged: S.plugged, charging: S.charging, scarf: S.scarf, sun: S.sun, ...c}); }
  function all() { return [...document.querySelectorAll('[data-wt]')]; }
  function render() {
    for (const el of all()) {
      const full = el.dataset.wt !== 'head';
      mount(el, {view: full ? 'full' : 'head'});
    }
    document.querySelectorAll('.wt-name').forEach(e => { e.textContent = opts.name || 'Wattson'; });
    applyTrack(lastPt.x, lastPt.y);
  }
  function setClasses() {
    for (const s of document.querySelectorAll('.wt-svg')) {
      s.classList.remove(...[...s.classList].filter(c => /^(m|p)-/.test(c)));
      s.classList.add('m-' + effMood(), 'p-' + S.pose);
      s.classList.toggle('plugged', S.plugged); s.classList.toggle('charging', S.charging);
    }
  }
  function setState(p) {
    const need = ('plugged' in p && p.plugged !== S.plugged) || ('scarf' in p && p.scarf !== S.scarf) || ('sun' in p && p.sun !== S.sun);
    Object.assign(S, p);
    if (!S.override && !('pose' in p)) S.pose = poseFor(S.base);
    if (need) render(); else setClasses();
  }
  function temp(mood, ms = 4000, pose) {
    S.override = mood; S.pose = pose || poseFor(mood); setClasses();
    clearTimeout(temp.t); temp.t = setTimeout(() => { S.override = null; S.pose = poseFor(S.base); setClasses(); }, ms);
  }

  /* ---------- bulle ---------- */
  const bubble = () => document.getElementById('wtBubble'), say$ = () => document.getElementById('wtSay');
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function showText(t, instant) {
    const el = say$(); if (!el) return;
    clearInterval(showText.t); S.typing++;
    const bub = bubble(); bub.classList.add('on');
    const mine = S.typing;
    if (instant || reduced()) { el.textContent = t; return; }
    let i = 0; el.textContent = ''; document.body.classList.add('wt-talking');
    showText.t = setInterval(() => {
      if (mine !== S.typing) return clearInterval(showText.t);
      el.textContent = t.slice(0, ++i);
      if (i >= t.length) { clearInterval(showText.t); document.body.classList.remove('wt-talking'); }
    }, 16);
  }
  function say(text, hold = 7000) {
    if (!text) return;
    showText(text);
    clearTimeout(S.hold);
    S.hold = setTimeout(() => {
      S.hold = 0;
      const d = defaultFor(S.tab);
      if (d) showText(d, true); else bubble()?.classList.remove('on');
    }, hold);
  }
  const ATELIER = 'Alors, on me relooke ? 😸 Clique sur moi : la tête, le ventre, la queue, la patte… chacun réagit !';
  const defaultFor = tab => (tab === 'charge' ? S.dflt : tab === 'wattson' ? ATELIER : '');
  function setDefault(text) {
    const changed = text !== S.dflt; S.dflt = text;
    if (S.tab === 'charge' && !S.hold && changed) showText(text, true);   // a passing remark keeps the floor; it falls back to this afterwards
  }

  /* ---------- placement : grand dans le héros (onglet Charge), petit dans le coin ailleurs ---------- */
  function place(tab) {
    S.tab = tab;
    const wt = document.getElementById('wt'); if (!wt) return;
    const slots = {charge: 'wtSlot', wattson: 'wtAtelierSlot'}, dock = document.getElementById('wtDock');
    (document.getElementById(slots[tab]) || dock).append(wt);
    wt.classList.toggle('in-hero', tab === 'charge'); wt.classList.toggle('in-atelier', tab === 'wattson');
    wt.classList.toggle('in-dock', !(tab in slots));
    dock.hidden = tab in slots || !opts.dock;
    const d = defaultFor(tab);
    if (!S.hold) { if (d) showText(d, true); else bubble()?.classList.remove('on'); }
  }

  /* ---------- yeux qui suivent la souris ---------- */
  const lastPt = {x: innerWidth / 2, y: innerHeight / 2};
  let raf = 0;
  function applyTrack(mx, my) {
    for (const s of document.querySelectorAll('.wt-svg')) {
      const hd = s.querySelector('.wt-headg'); if (!hd) continue;
      const r = hd.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height * .55;
      const nx = clamp((mx - cx) / 360, -1, 1), ny = clamp((my - cy) / 300, -1, 1);
      const laser = document.body.classList.contains('wt-laser');
      s.style.setProperty('--px', (nx * 4.6).toFixed(2) + 'px'); s.style.setProperty('--py', (ny * 4).toFixed(2) + 'px');
      s.style.setProperty('--tilt', (nx * (laser ? 9 : 5)).toFixed(2) + 'deg'); s.style.setProperty('--hy', (ny * 2).toFixed(2) + 'px');
    }
  }
  addEventListener('pointermove', e => { lastPt.x = e.clientX; lastPt.y = e.clientY; if (!raf) raf = requestAnimationFrame(() => { raf = 0; applyTrack(lastPt.x, lastPt.y); }); poke(); }, {passive: true});

  /* ---------- petits secrets ---------- */
  let clicks = [], idleT = 0, asleep = false, typed = '', konami = 0, laserOn = false, laserT = 0;
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  function hearts(host) {
    if (reduced()) return;
    for (let i = 0; i < 6; i++) {
      const h = document.createElement('i'); h.className = 'wt-fx-heart'; h.textContent = rnd(['💗', '💖', '😻', '🐾']);
      h.style.left = (30 + Math.random() * 40) + '%'; h.style.animationDelay = (i * .12) + 's'; host.append(h); setTimeout(() => h.remove(), 2200);
    }
  }
  function poke() {
    if (asleep) { asleep = false; S.override = null; S.pose = poseFor(S.base); setClasses(); temp('surprised', 900, 'wave'); say(line('wake')); }
    clearTimeout(idleT); idleT = setTimeout(sleep, 90000);
  }
  function sleep() { asleep = true; S.override = 'sleepy'; S.pose = 'rest'; setClasses(); say(new Date().getHours() >= 22 || new Date().getHours() < 6 ? line('night') : line('sleep'), 9000); }
  function onHit(e) {
    const host = e.target.closest('.wt-svg'); if (!host) return;
    const hit = e.target.closest('[data-hit]')?.dataset.hit || 'head', box = host.closest('#wt, [data-wt]') || host;
    const now = Date.now(); clicks = clicks.filter(t => now - t < 6000); clicks.push(now);
    if (clicks.length >= 12) { clicks = []; zoomies(); return; }
    if (clicks.length === 6) say(line('calm'));
    else if (hit === 'head') { temp('love', 2600, 'cheer'); say(line('pet')); hearts(document.getElementById('wt') || box); }
    else if (hit === 'belly') { temp('surprised', 1400); say(line('belly')); }
    else if (hit === 'tail') { host.classList.remove('whip'); void host.getBoundingClientRect(); host.classList.add('whip'); temp('surprised', 1400); say(line('tail')); }
    else if (hit === 'paw') { host.classList.remove('five'); void host.getBoundingClientRect(); host.classList.add('five'); temp('happy', 1800, 'wave'); say(line('paw')); }
  }
  function zoomies() {
    const wt = document.getElementById('wt'); if (!wt) return;
    wt.classList.add('zoom'); temp('happy', 2600, 'cheer'); say(line('zoom')); setTimeout(() => wt.classList.remove('zoom'), 2600);
  }
  function turbo() {
    document.body.classList.add('wt-turbo'); S.sun = true; render(); temp('cool', 7000, 'cheer'); say(line('turbo'), 7000);
    setTimeout(() => { document.body.classList.remove('wt-turbo'); S.sun = false; render(); }, 7000);
  }
  function laser(on) {
    laserOn = on; document.body.classList.toggle('wt-laser', on);
    let dot = document.getElementById('wtDot');
    if (on) {
      if (!dot) { dot = document.createElement('div'); dot.id = 'wtDot'; document.body.append(dot); }
      const mv = e => { dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; };
      laser.mv = mv; addEventListener('pointermove', mv); dot.style.transform = `translate(${lastPt.x}px,${lastPt.y}px)`;
      temp('surprised', 60000, 'point'); laserT = setTimeout(() => say(line('laser'), 8000), 4500);
    } else {
      removeEventListener('pointermove', laser.mv); dot?.remove(); clearTimeout(laserT);
      S.override = null; S.pose = poseFor(S.base); setClasses(); say(line('laserOff'));
    }
  }
  addEventListener('keydown', e => {
    poke();
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    konami = k === KONAMI[konami] ? konami + 1 : (k === KONAMI[0] ? 1 : 0);
    if (konami === KONAMI.length) { konami = 0; turbo(); }
    if (k === 'l' && !e.ctrlKey && !e.metaKey && !e.altKey) laser(!laserOn);
    if (e.key.length === 1) { typed = (typed + k).slice(-8); if (typed.endsWith('miaou')) { typed = ''; temp('happy', 2200, 'wave'); say(line('meow')); } else if (typed.endsWith('wattson')) { typed = ''; temp('happy', 2200, 'wave'); say(line('hello')); } }
  });
  document.addEventListener('click', e => { if (e.target.closest('.wt-svg') && !e.target.closest('[data-wt=head]')) onHit(e); });

  /* ---------- réactions de l'appli ---------- */
  function react(kind, text = '') {
    if (asleep) return;
    if (kind === 'action') { temp('happy', 2200, 'wave'); say(line('action')); }
    else if (kind === 'error') { temp('worried', 4000); say(line('error')); }
    else if (kind === 'session') { if (/^Début/.test(text)) { temp('charging', 4000, 'cheer'); say(line('session')); } }
    else if (kind === 'party') { temp('happy', 6000, 'cheer'); say(line('party'), 9000); }
  }
  function startIdleQuips() {
    const loop = () => {
      setTimeout(() => {
        if (!asleep && !document.hidden && !S.hold && Math.random() < .8) say(line('idle'), 9000);
        loop();
      }, 55000 + Math.random() * 45000);
    };
    loop();
  }

  /* ---------- réglages (serveur) + atelier ---------- */
  const H = () => ({'Content-Type': 'application/json', 'X-Enyaq-Token': document.querySelector('meta[name=enyaq-token]').content});
  async function load() {
    try { const j = await (await fetch('/api/wattson')).json(); opts = {...DEFAULTS, ...j}; } catch { opts = {...DEFAULTS}; }
    render(); place(S.tab); buildAtelier();
  }
  let saveT = 0;
  function save(announce) {
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      try { await fetch('/api/wattson', {method: 'POST', headers: H(), body: JSON.stringify(opts)}); if (announce) say(line('saved')); } catch { /* hors ligne : pas grave */ }
    }, 350);
  }
  function set(k, v, announce = true) { opts[k] = v; if (k === 'dock') place(S.tab); render(); setClasses(); buildAtelier(); save(announce && k !== 'name'); if (k === 'name') say(line('name')); }
  function buildAtelier() {
    const host = document.getElementById('wtAtelier'); if (!host) return;
    const sw = (key, map) => Object.entries(map).map(([id, c]) => `<button type="button" class="wt-sw${opts[key] === id ? ' on' : ''}" data-k="${key}" data-v="${id}" title="${LABELS[key][id]}" aria-label="${LABELS[key][id]}" style="--c:${c}"></button>`).join('');
    const seg = key => `<div class="seg">${Object.entries(LABELS[key]).map(([id, l]) => `<button type="button" class="${opts[key] === id ? 'on' : ''}" data-k="${key}" data-v="${id}">${l}</button>`).join('')}</div>`;
    const focus = document.activeElement?.id === 'wtNameIn';
    host.innerHTML = `
      <div class="wt-field"><label for="wtNameIn">Son prénom</label><input id="wtNameIn" maxlength="20" value="${esc(opts.name)}" autocomplete="off" spellcheck="false"></div>
      <div class="wt-field"><label>Pelage</label><div class="wt-sws">${sw('fur', FUR)}</div></div>
      <div class="wt-field"><label>Motif</label>${seg('pattern')}</div>
      <div class="wt-field"><label>Yeux</label><div class="wt-sws">${sw('eyes', EYES)}</div></div>
      <div class="wt-field"><label>Lunettes</label>${seg('glasses')}</div>
      <div class="wt-field"><label>Chapeau</label>${seg('hat')}</div>
      <div class="wt-field"><label>Collier</label><div class="wt-sws">${sw('collar', COLLAR)}</div></div>
      <div class="wt-field"><label>Sa façon de parler</label>${seg('tone')}</div>
      <div class="wt-field"><label class="wt-check"><input type="checkbox" id="wtDockIn" ${opts.dock ? 'checked' : ''}> <span>Le laisser se promener dans les autres onglets</span></label></div>
      <div class="btns" style="margin-top:6px"><button type="button" class="btn" id="wtDice">🎲 Surprends-moi</button><button type="button" class="btn" id="wtReset">Remettre Wattson d'origine</button></div>`;
    if (focus) { const i = document.getElementById('wtNameIn'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('#wtAtelier [data-k]');
    if (b) return set(b.dataset.k, b.dataset.v);
    if (e.target.closest('#wtDice')) {
      const pick = m => rnd(Object.keys(m)), o = {...opts};
      o.fur = pick(FUR); o.eyes = pick(EYES); o.collar = pick(COLLAR); o.pattern = pick(LABELS.pattern); o.hat = pick(LABELS.hat); o.glasses = rnd(['expert', 'soleil', 'aucune', 'expert']);
      opts = o; render(); setClasses(); buildAtelier(); save(true); temp('surprised', 1200); return;
    }
    if (e.target.closest('#wtReset')) { opts = {...DEFAULTS}; render(); setClasses(); buildAtelier(); save(false); place(S.tab); temp('happy', 2000, 'wave'); say(line('hello')); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'wtNameIn') set('name', e.target.value.replace(/[^\p{L}\p{N} '’-]/gu, '').slice(0, 20) || 'Wattson'); });
  document.addEventListener('change', e => { if (e.target.id === 'wtDockIn') set('dock', e.target.checked, false); });

  /* ---------- démarrage ---------- */
  function init() {
    load();
    poke(); startIdleQuips();
    setTimeout(() => { temp('happy', 2600, 'wave'); say(line('hello'), 6500); }, 900);
  }
  return {svg, render, setState, say, setDefault, moodText, place, react, temp, init, get opts() { return opts; }, FUR, EYES, COLLAR, LABELS, DEFAULTS, _set: o => { opts = {...DEFAULTS, ...o}; }};
})();
