/**
 * 🎯 Du flou au concret : quand une mission est trop vague (« sors de ta zone de confort »), elle devient une action
 * précise, différente à chaque fois qu'elle tombe. Sous le titre, une ligne dit comment faire ou quand c'est réussi.
 * L'identifiant de la mission ne change pas : l'historique, l'XP et les badges restent justes.
 * Titres : 60 caractères au plus (c'est ce que la montre affiche).
 */
type Defi = [titre: string, detail: string]

export const DEFIS: Record<string, Defi[]> = {
  inconfort: [
    ['Demander une réduction ou un petit geste', 'Au café, en magasin ou en ligne. Réussi dès que tu as osé demander, même si c\'est non.'],
    ['Poser une question à voix haute devant un groupe', 'En cours, en réunion ou à la salle. Une seule suffit.'],
    ['Téléphoner au lieu d\'écrire', 'Choisis le message que tu allais envoyer aujourd\'hui, et appelle.'],
    ['Manger ou boire un café seul, sans téléphone', '15 min en terrasse ou au resto, téléphone dans la poche.'],
    ['Dire non à une demande qui ne t\'arrange pas', 'Une phrase polie, sans inventer d\'excuse.'],
    ['Demander ce que tu pourrais faire mieux', 'À un proche ou un collègue. Tu écoutes, tu notes, tu ne te défends pas.'],
    ['Te filmer 2 min en train de parler, puis te regarder', 'Sujet libre. Note une chose bien et une chose à améliorer.'],
    ['Parler 2 min avec un voisin ou un commerçant', 'Commence par une vraie question : sa journée, son métier, le quartier.'],
    ['Envoyer le message que tu repousses', 'Celui auquel tu penses en lisant cette ligne. 5 min, puis envoyé.'],
    ['Régler un malentendu qui traîne', 'Un message ou un appel : « je voulais revenir sur… ».'],
    ['Montrer un travail pas fini à quelqu\'un', 'Un projet, un texte, une figure. Demande un seul avis.'],
    ['Faire l\'exercice que tu évites toujours', '3 séries de celui que tu sautes parce que tu n\'es pas bon dessus.'],
    ['Sortir une heure sans téléphone', 'Il reste à la maison. Courses, marche, musée : comme tu veux.'],
    ['Écrire à une personne que tu admires', '3 phrases : ce que tu aimes dans son travail, puis une question précise.'],
  ],
  apprendre: [
    ['Apprendre 15 min : lire un article Wikipédia au hasard', 'Bouton « Article au hasard ». Retiens 3 faits que tu pourrais raconter.'],
    ['Apprendre 15 min : un raccourci ou une fonction Excel', 'Une que tu ne connais pas, testée sur un vrai fichier.'],
    ['Apprendre 15 min : comment marche un objet du quotidien', 'Frigo, GPS, carte bancaire… Explique-le ensuite en 3 phrases.'],
    ['Apprendre 15 min : un biais psychologique', 'Ancrage, aversion à la perte… Trouve un exemple dans ta semaine.'],
    ['Apprendre 15 min : un moment d\'histoire économique', '1929, 1987, 2008… Que s\'est-il passé, et pourquoi ?'],
    ['Apprendre 15 min : 5 capitales ou 5 drapeaux inconnus', 'Teste-toi une heure plus tard, sans regarder.'],
  ],
  ia: [
    ['IA, 15 min : lui faire critiquer un de tes textes', 'Un mail, un CV, une note. Garde les 2 meilleures remarques.'],
    ['IA, 15 min : automatiser une tâche que tu répètes', 'Renommer des fichiers, trier un tableau, résumer un PDF…'],
    ['IA, 15 min : te faire interroger comme en entretien', '5 questions sur un sujet, une par une, avec correction.'],
    ['IA, 15 min : essayer un outil jamais utilisé', 'Image, son, code ou recherche. Note à quoi il pourrait te servir.'],
    ['IA, 15 min : la même question à deux modèles', 'Compare : lequel se trompe, lequel explique mieux ?'],
  ],
  emotion: [
    ['Noter l\'émotion la plus forte du jour et sa cause', '« J\'ai ressenti … quand … parce que … ». Une phrase suffit.'],
    ['Noter ce qui t\'a énervé, et ce que tu voulais vraiment', '2 lignes : le fait, puis le besoin derrière.'],
    ['Noter un moment où tu t\'es senti fier aujourd\'hui', 'Même petit. Qu\'est-ce que tu as fait pour qu\'il arrive ?'],
  ],
  compliment: [
    ['Dire à quelqu\'un une qualité précise que tu vois en lui', 'Pas « t\'es cool » : une qualité, et un moment où tu l\'as vue.'],
    ['Féliciter quelqu\'un pour son travail', 'Un collègue, un serveur, un coach. Dis ce qui était bien, exactement.'],
    ['Remercier quelqu\'un pour un service passé', 'Un message : « je repense à la fois où… ».'],
  ],
  service: [
    ['Rendre un service : une corvée à la place de quelqu\'un', 'Vaisselle, poubelles, courses. Sans qu\'on te le demande.'],
    ['Rendre un service : envoyer une info utile à un ami', 'Une offre, un article, un contact qui colle à son projet.'],
    ['Rendre un service : aider 10 min sur un problème', 'Demande « tu bloques sur quoi en ce moment ? ».'],
  ],
  ecoute: [
    ['Poser 3 questions de suite avant de parler de toi', 'Dans une seule conversation. Compte-les.'],
    ['Reformuler ce qu\'on te dit avant de répondre', '« Si je comprends bien… ». Une fois, dans une vraie discussion.'],
    ['10 min de discussion, téléphone hors de vue', 'Tu écoutes sans couper la parole et sans donner de conseil.'],
  ],
  idee: [
    ['Noter 5 idées de business en 10 min', 'Même mauvaises. Entoure la moins mauvaise.'],
    ['Noter un problème qui t\'agace, et 3 solutions', 'Un truc vécu cette semaine. C\'est là que naissent les projets.'],
    ['Noter une idée de contenu et son premier paragraphe', 'Post, vidéo ou article. 5 lignes, pas plus.'],
  ],
  skill: [
    ['Skill : 10 essais d\'OAH de chaque côté', 'Repos complet entre les essais. Compte ceux tenus 3 s ou plus.'],
    ['Skill : 10 min de planche lean et de straddle', 'Bras tendus, épaules devant. Arrête avant que la forme casse.'],
    ['Skill : 10 min d\'équilibre, poitrine face au mur', 'Décolle un pied, puis l\'autre. Le but : la ligne, pas la durée.'],
    ['Skill : filmer 5 essais et corriger une seule chose', 'Regarde, choisis un défaut, refais 5 essais.'],
  ],
  repousse: [
    ['Faire 15 min de la tâche que tu repousses le plus', 'Lance un minuteur, avant toute autre chose. Tu peux t\'arrêter après.'],
    ['Finir une petite tâche qui traîne depuis une semaine', 'Un mail, un papier, un rendez-vous à prendre. Moins de 20 min.'],
    ['Découper ta plus grosse tâche en 3, et faire la 1re', 'Chaque morceau doit tenir en 30 min. Note les deux autres.'],
  ],
  podcast: [
    ['Écouter un épisode de podcast et en retenir 3 idées', 'Écris-les : si tu n\'en trouves pas 3, il ne valait pas le coup.'],
    ['Regarder une vidéo de 15 min sur un sujet inconnu', 'Puis explique-la en 30 s, à voix haute.'],
    ['Écouter un podcast d\'un domaine opposé au tien', 'Biologie, histoire, art… Trouve un lien avec ce que tu fais.'],
  ],
  // --- Semaine
  'h-nouveau': [
    ['Tester un sport ou un cours jamais essayé', 'Escalade, boxe, danse, yoga… Une séance d\'essai suffit.'],
    ['Aller dans un quartier ou une ville jamais visités', 'Au moins une heure sur place, à pied.'],
    ['Goûter une cuisine que tu ne connais pas', 'Au resto ou maison : éthiopien, péruvien, géorgien…'],
    ['Aller à un événement où tu ne connais personne', 'Conférence, meetup, expo, tournoi. Parle à une personne.'],
    ['Passer une matinée sans téléphone', 'Du réveil à midi. Préviens tes proches avant.'],
  ],
  'h-creatif': [
    ['Créer : 10 photos sur un même thème', 'Une couleur, des ombres, des mains… Garde les 3 meilleures.'],
    ['Créer : dessiner un objet de chez toi pendant 20 min', 'Sans gomme. Le résultat ne compte pas, finir oui.'],
    ['Créer : une boucle musicale de 30 s', 'Sur une appli gratuite ou un instrument, enregistrée.'],
    ['Créer : écrire une histoire de 10 lignes', 'Première phrase imposée : « Il ne restait plus qu\'une minute ».'],
    ['Créer : monter une vidéo de 30 s', 'Avec les clips de ta semaine ou d\'une séance.'],
  ],
  'h-service': [
    ['Aider quelqu\'un pendant une heure', 'Déménagement, révisions, bricolage, CV : demande à tes proches.'],
    ['Donner un sac de vêtements ou d\'objets', 'Association, borne de don ou voisin.'],
    ['Mettre deux personnes en contact', 'Deux amis qui auraient intérêt à se parler. Un message suffit.'],
  ],
}

/** Comment faire, pour les missions déjà claires mais qui méritent un mode d'emploi */
export const PRECISIONS: Record<string, string> = {
  poignets: 'Cercles, flexions et extensions au sol, puis 1 min d\'appui doux.',
  gratitude: '3 choses précises de la journée, pas « ma famille » : un moment.',
  ranger: 'Minuteur de 10 min, une seule zone : bureau, sac ou cuisine.',
  proche: 'Quelqu\'un à qui tu n\'as pas écrit depuis deux semaines.',
  lumiere: 'Dehors, dans l\'heure qui suit ton réveil, même par temps gris.',
  pompes: 'Par exemple 5 séries de 10, une par heure.',
  gainage: 'Par exemple 6 fois 30 s, avec 30 s de repos.',
  demain: 'Tes 3 priorités, et l\'heure à laquelle tu fais la première.',
  legumes: 'Au moins une poignée à chaque repas.',
  proteines: 'Une portion de la taille de ta paume : œufs, viande, poisson, tofu, skyr.',
  sucre: 'Fruits autorisés. Pas de soda, gâteau, bonbon ni sauce sucrée.',
  presse: 'Les Échos, FT, Bloomberg… Résume un article en une phrase.',
  marches: 'Note un taux, un spread et un indice qui ont bougé, et pourquoi.',
  anglais: 'Podcast, article ou à voix haute. Note 3 mots nouveaux.',
  feynman: '2 min, comme à un enfant de 10 ans. Là où tu bloques, relis.',
  'zero-plainte': 'À chaque plainte, propose une solution à voix haute à la place.',
  posture: 'Une alarme par heure, 1 min debout. Réussi avec 5 pauses.',
  notifs: 'Mode Concentration activé, deux blocs d\'une heure.',
  'h-apprendre': 'Un seul sujet pour les trois sessions : tu iras plus loin.',
  'h-admin': 'Impôts, mutuelle, banque, papiers : celle qui te pèse le plus.',
  'h-depenses': 'Rien d\'autre que manger, te loger et te déplacer.',
  'h-bilan': '3 lignes : ce qui a marché, ce qui a coincé, un seul changement.',
  'h-influence': 'Rareté, urgence, preuve sociale… En magasin, dans une pub, en réunion.',
  'h-mentor': 'Prépare 3 questions précises, et 20 min maximum.',
  'h-reseau': 'Un message court : un souvenir commun, puis une question.',
  'h-portefeuille': 'Volatilité, plus grosse ligne, écart avec ta cible. Une décision écrite.',
}
