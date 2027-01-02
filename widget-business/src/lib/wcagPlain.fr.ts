/* French report copy. Keys are identical to the English dictionaries in
   wcagPlain.ts — only the values are translated. Fallback is per key, so a
   key missing here renders in English rather than vanishing. */
import type { PlainRule } from "./wcagPlain";

export const PLAIN_FR: Record<string, PlainRule> = {
  "reflow-height-unreachable": {
    plain: "Panneau fixe qui cache ses boutons",
    impact: "Qui zoome pour lire ne peut pas atteindre ces boutons, même en faisant défiler.",
  },
  "reflow-height-pinned": {
    plain: "Les barres fixes remplissent l’écran zoomé",
    impact: "Qui zoome ne voit que les barres. Il ne reste pas de place pour la page.",
  },
  "reflow-height-pinned-advisory": {
    plain: "Peu de lignes entre les barres fixes",
    impact: "Qui zoome voit quelques lignes à la fois et perd sa place à chaque défilement.",
  },
  "contrast-over-image": {
    plain: "Texte trop pâle sur une image",
    impact: "Les personnes malvoyantes, et toute personne qui lit au soleil, perdent les mots posés sur un fond clair ou chargé.",
  },
  "form-error-silent": {
    plain: "Formulaire qui refuse sans expliquer",
    impact: "Qui oublie un champ appuie sur le bouton et rien ne se passe. Beaucoup abandonnent.",
  },
  "timing-meta-refresh": {
    found: (n) => (n === 1 ? "La page se recharge toute seule, ou passe à une autre page, après un délai fixe. Rien ne propose de l’arrêter." : "{n} instructions du code rechargent la page, ou passent à une autre, après un délai fixe. Aucune ne peut être arrêtée.".replace("{n}", String(n))),
    plain: "La page se recharge après un délai fixe",
    impact:
      "Qui est encore en train de lire, ou au milieu du formulaire, est renvoyé au début sans prévenir.",
  },
  "aria-allowed-role": {
    plain: "Élément annoncé comme ce qu’il n’est pas",
    found: (n) =>
      `${n} ${n === 1 ? "élément est désigné" : "éléments sont désignés"} dans le code avec un rôle que ${n === 1 ? "son type" : "leur type"} d’élément n’autorise pas.`,
    impact:
      "Les lecteurs d’écran annoncent la mauvaise chose, par exemple un bouton qui est en fait un lien.",
  },
  "aria-allowed-attr": {
    plain: "Un réglage que l’élément ne peut pas utiliser",
    found: (n) =>
      `${n} ${n === 1 ? "élément porte des réglages que son" : "éléments portent des réglages que leur"} type de balise n’a pas le droit d’avoir.`,
    impact: "Les lecteurs d’écran peuvent annoncer de mauvais mots, ou sauter l’élément.",
  },
  "aria-prohibited-attr": {
    plain: "Une étiquette qui n’est jamais lue",
    found: (n) =>
      `${n} ${n === 1 ? "élément porte" : "éléments portent"} un libellé que le code n’autorise pas sur ce type de balise.`,
    impact:
      "Les lecteurs d’écran ignorent le libellé et annoncent le texte qui se trouve dedans, souvent rien.",
  },
  "aria-required-children": {
    plain: "Des menus ou des listes sans leurs entrées",
    found: (n) =>
      `${n} ${n === 1 ? "contrôle est désigné dans le code comme un menu ou une liste, mais ne contient" : "contrôles sont désignés dans le code comme des menus ou des listes, mais ne contiennent"} aucune des entrées ${n === 1 ? "qu’il exige" : "qu’ils exigent"}.`,
    impact: "Les lecteurs d’écran n’en déduisent pas la structure, donc personne ne peut y naviguer.",
  },
  "aria-required-parent": {
    plain: "Élément de liste hors de sa liste",
    found: (n) =>
      `${n} ${n === 1 ? "élément est désigné comme une partie" : "éléments sont désignés comme des parties"} d’un contrôle plus grand, un onglet par exemple, mais ${n === 1 ? "se trouve" : "se trouvent"} en dehors.`,
    impact:
      "Les lecteurs d’écran ne peuvent pas dire lequel il est sur combien, et les flèches du clavier n’ont rien à parcourir.",
  },
  "landmark-unique": {
    plain: "Deux zones de page portent le même nom",
    found: (n) =>
      `${n} ${n === 1 ? "région porte le même nom qu’une autre" : "régions portent le même nom que d’autres"}.`,
    impact:
      "Les utilisateurs de lecteurs d’écran obtiennent une liste d’entrées identiques et ne peuvent pas les distinguer.",
  },
  "landmark-no-duplicate-banner": {
    plain: "Plus d’un en-tête de page",
    found: () =>
      `La page marque plus d’une zone comme son en-tête.`,
    impact: "Les lecteurs d’écran listent plusieurs en-têtes, donc personne ne sait lequel est le vrai.",
  },
  "landmark-no-duplicate-contentinfo": {
    plain: "Plus d’un pied de page",
    found: () =>
      `La page marque plus d’une zone comme son pied de page.`,
    impact: "Les lecteurs d’écran listent plusieurs pieds de page, et les gens ne savent pas lequel est lequel.",
  },
  "landmark-no-duplicate-main": {
    plain: "Plus d’une zone de contenu principal",
    found: () =>
      `Plus d’une zone est marquée comme le contenu principal.`,
    impact: "Le lien d’accès direct au contenu peut mener les gens à la mauvaise partie de la page.",
  },
  "landmark-banner-is-top-level": {
    plain: "En-tête imbriqué dans une autre zone",
    found: () =>
      `L’en-tête se trouve dans une autre région au lieu d’être à côté d’elle.`,
    impact: "Les utilisateurs de lecteurs d’écran ne peuvent pas y aller directement comme ils s’y attendent.",
  },
  "landmark-contentinfo-is-top-level": {
    plain: "Pied de page imbriqué dans une autre zone",
    found: () =>
      `Le pied de page se trouve dans une autre région au lieu d’être à côté d’elle.`,
    impact: "Les utilisateurs de lecteurs d’écran ne peuvent pas y aller directement comme ils s’y attendent.",
  },
  "skip-link": {
    plain: "Le lien d’évitement ne mène nulle part",
    found: (n) =>
      `${n} ${n === 1 ? "lien d’évitement pointe" : "liens d’évitement pointent"} vers une partie de la page qui n’existe pas.`,
    impact:
      "Les personnes qui naviguent au clavier l’activent et restent où elles étaient, puis parcourent tout le menu quand même.",
  },
  "component-skip-link-dead": {
    plain: "Le lien d’évitement ne mène nulle part",
    found: (n) =>
      `${n} ${n === 1 ? "lien d’évitement pointe" : "liens d’évitement pointent"} vers une partie de la page qui n’existe pas.`,
    impact:
      "Les personnes qui naviguent au clavier l’activent et restent où elles étaient, puis parcourent tout le menu quand même.",
  },
  "image-redundant-alt": {
    plain: "La description d’image répète le texte voisin",
    found: (n) =>
      `${n} ${n === 1 ? "image reprend, dans sa description, les mots déjà écrits à côté d’elle" : "images reprennent, dans leurs descriptions, les mots déjà écrits à côté d’elles"}.`,
    impact: "Les utilisateurs de lecteurs d’écran entendent deux fois les mêmes mots.",
  },
  "color-contrast": {
    research:
      "Le texte trop peu contrasté est le défaut le plus fréquent du relevé annuel de WebAIM sur un million de pages d’accueil.",
    plain: "Texte trop pâle pour être lu",
    found: (n) =>
      `${n} ${n === 1 ? "passage de texte est trop proche en couleur de son fond" : "passages de texte sont trop proches en couleur de leur fond"}.`,
    impact:
      "Ce texte est difficile à lire en plein soleil, sur un écran bon marché, dans une pièce sombre ou avec une vue imparfaite.",
  },
  "image-alt": {
    research:
      "Les images sans description comptent parmi les défauts les plus fréquents du relevé annuel de WebAIM sur un million de pages d’accueil.",
    plain: "Les images n’ont pas de description",
    found: (n) =>
      `${n} ${n === 1 ? "image n’a" : "images n’ont"} aucune description dans le code.`,
    impact: "Les utilisateurs de lecteurs d’écran n’entendent rien pour ces images.",
  },
  "svg-img-alt": {
    plain: "Les icônes n’ont pas de description",
    found: (n) =>
      `${n} ${n === 1 ? "icône marquée comme image n’a" : "icônes marquées comme images n’ont"} pas de description.`,
    impact:
      "Quand l’icône est le seul libellé d’un contrôle, un lecteur d’écran n’a rien à annoncer.",
  },
  "input-image-alt": {
    plain: "Le bouton-image n’a pas de description",
    found: (n) =>
      `${n} ${n === 1 ? "image utilisée comme bouton n’a" : "images utilisées comme boutons n’ont"} pas de description.`,
    impact: "Les utilisateurs de lecteurs d’écran ne savent pas ce que fait le bouton, donc ils ne finissent pas.",
  },
  "link-name": {
    research:
      "Les liens vides comptent parmi les défauts les plus fréquents du relevé annuel de WebAIM sur un million de pages d’accueil.",
    plain: "Des liens sans texte lisible",
    found: (n) =>
      `${n} ${n === 1 ? "lien n’a" : "liens n’ont"} ni mots ni libellé.`,
    impact:
      "Dans la liste des liens d’un lecteur d’écran, il apparaît comme le seul mot « lien ».",
  },
  "link-text-vague": {
    found: (n) => (n === 1 ? "Un lien ne dit que quelque chose comme « en savoir plus » ou « ici ». Lu seul, il ne dit pas où il mène." : "{n} liens ne disent que quelque chose comme « en savoir plus » ou « ici ». Lu seul, aucun ne dit où il mène.".replace("{n}", String(n))),
    plain: "Les liens ne disent que « en savoir plus »",
    impact:
      "Dans la liste des liens d’un lecteur d’écran, ils se lisent tous pareil.",
  },
  "label-content-name-mismatch": {
    plain: "Le nom lu diffère du libellé",
    found: (n) =>
      `${n} ${n === 1 ? "contrôle affiche" : "contrôles affichent"} certains mots et ${n === 1 ? "porte" : "portent"} un autre nom dans le code.`,
    impact: "Les personnes qui utilisent la commande vocale disent les mots qu’elles voient, et le contrôle ne réagit pas. Avec un lecteur d’écran, on entend un autre nom que celui affiché à l’écran.",
  },
  "button-name": {
    research:
      "Les boutons sans libellé comptent parmi les défauts les plus fréquents du relevé annuel de WebAIM sur un million de pages d’accueil.",
    plain: "Les boutons n’ont pas de libellé",
    found: (n) =>
      `${n} ${n === 1 ? "bouton n’a" : "boutons n’ont"} ni mots à l’intérieur ni nom dans le code.`,
    impact: "Les utilisateurs de lecteurs d’écran ne savent pas ce qu’il fait avant d’appuyer dessus.",
  },
  label: {
    research:
      "Les champs de formulaire sans libellé sont près du haut du relevé annuel de WebAIM sur un million de pages d’accueil. Dans l’étude britannique Click-Away Pound, la plupart des personnes bloquées ainsi en plein achat sont parties sans se plaindre. Elles ont acheté ailleurs.",
    plain: "Les champs de formulaire n’ont pas de libellé",
    found: (n) =>
      `${n} ${n === 1 ? "champ de formulaire n’est pas relié" : "champs de formulaire ne sont pas reliés"} à un libellé dans le code.`,
    impact: "Les utilisateurs de lecteurs d’écran ne savent pas quoi mettre dans chaque case.",
  },
  "select-name": {
    plain: "Une liste déroulante sans libellé",
    found: (n) =>
      `${n} ${n === 1 ? "liste déroulante n’a" : "listes déroulantes n’ont"} pas de libellé dans le code.`,
    impact: "Les gens ne savent pas ce qu’ils choisissent.",
  },
  "document-title": {
    plain: "La page n’a pas de titre",
    found: () =>
      `La page n’a pas de titre : l’onglet du navigateur et le lecteur d’écran se rabattent tous deux sur l’adresse.`,
    impact: "Les onglets, les favoris, l’historique et les résultats de recherche n’affichent rien d’utile.",
  },
  "html-has-lang": {
    research:
      "La langue du document absente est l’un des six défauts que WebAIM trouve le plus souvent dans son relevé annuel d’un million de pages d’accueil.",
    plain: "La page ne déclare aucune langue",
    found: () => `La page ne déclare pas dans quelle langue elle est écrite.`,
    impact: "Les lecteurs d’écran lisent la page avec le mauvais accent.",
  },
  "html-lang-valid": {
    plain: "La langue déclarée n’est pas valide",
    found: () => `La page déclare une langue, mais pas une que les logiciels reconnaissent.`,
    impact: "Les gens entendent vos mots avec la mauvaise voix, mal prononcés.",
  },
  "heading-order": {
    plain: "Les titres sautent des niveaux",
    found: (n) =>
      `À ${n} ${n === 1 ? "endroit" : "endroits"}, un niveau de titre est sauté, par exemple un titre de niveau 2 suivi directement d’un titre de niveau 4.`,
    impact: "La plupart des utilisateurs de lecteurs d’écran naviguent par les titres. Avec des niveaux sautés, ils ne voient pas comment la page est organisée.",
  },
  "page-has-heading-one": {
    plain: "Pas de titre principal",
    found: () => `La page n’a pas de titre de premier niveau.`,
    impact: "Personne ne voit d’un coup d’œil de quoi parle la page.",
  },
  "empty-heading": {
    plain: "Un titre vide",
    found: (n) =>
      `${n} ${n === 1 ? "titre est vide" : "titres sont vides"}, sans aucun mot.`,
    impact: "Les gens qui naviguent par les titres tombent sur une entrée qui ne dit rien.",
  },
  "link-in-text-block": {
    plain: "Des liens signalés par la couleur seule",
    found: (n) =>
      `${n} ${n === 1 ? "lien dans le texte courant n’est signalé" : "liens dans le texte courant ne sont signalés"} que par la couleur, sans soulignement.`,
    impact: "Les personnes daltoniennes ne distinguent pas un lien du texte ordinaire.",
  },
  "meta-viewport": {
    plain: "Le zoom est bloqué",
    found: () => `La page bloque le zoom sur les téléphones.`,
    impact: "Qui a besoin d’un texte plus gros ne l’obtient pas.",
  },
  "meta-viewport-large": {
    plain: "Zoom limité à un niveau fixe",
    found: () =>
      `Le zoom fonctionne, mais la page le plafonne sous 500 %.`,
    impact:
      "Qui a besoin d’un très gros texte s’arrête au plafond.",
  },
  "frame-title": {
    plain: "Un cadre intégré sans titre",
    found: (n) =>
      `${n} ${n === 1 ? "cadre intégré n’a" : "cadres intégrés n’ont"} pas de titre.`,
    impact: "Les utilisateurs de lecteurs d’écran ne savent pas si le cadre contient une carte ou un formulaire avant d’y entrer.",
  },
  "duplicate-id-active": {
    plain: "Deux contrôles partagent un même nom dans le code",
    found: (n) =>
      `${n} ${n === 1 ? "nom dans le code est utilisé" : "noms dans le code sont utilisés"} plus d’une fois sur des contrôles.`,
    impact: "Les lecteurs d’écran peuvent lire le mauvais libellé, et le mauvais élément peut réagir au clic.",
  },
  list: {
    plain: "Une liste qui n’en est pas une dans le code",
    found: (n) =>
      `${n} ${n === 1 ? "liste est construite" : "listes sont construites"} avec, à l’intérieur, des entrées qui ne sont pas marquées comme entrées de liste.`,
    impact:
      "Les utilisateurs de lecteurs d’écran ne savent pas combien d’entrées il y a, et ne peuvent pas les parcourir.",
  },
  listitem: {
    plain: "Des entrées de liste hors de toute liste",
    found: (n) =>
      `${n} ${n === 1 ? "entrée de liste se trouve" : "entrées de liste se trouvent"} hors de toute liste.`,
    impact: "Les utilisateurs de lecteurs d’écran ne sont pas informés que les éléments vont ensemble.",
  },
  "aria-required-attr": {
    plain: "Un contrôle ne dit jamais son état",
    found: (n) =>
      `${n} ${n === 1 ? "contrôle a" : "contrôles ont"} un état, coché ou déplié par exemple, mais ne ${n === 1 ? "dit" : "disent"} jamais lequel.`,
    impact: "Les utilisateurs de lecteurs d’écran ne savent pas dans quel état il est, ni comment s’en servir.",
  },
  "aria-hidden-focus": {
    plain: "Le clavier s’arrête sur des éléments masqués",
    found: (n) =>
      `${n} ${n === 1 ? "élément est masqué" : "éléments sont masqués"} pour les lecteurs d’écran tout en restant ${n === 1 ? "accessible" : "accessibles"} au clavier.`,
    impact:
      "Les personnes qui tabulent arrivent sur un contrôle dont leur lecteur d’écran ne dit rien.",
  },
  "aria-dialog-name": {
    plain: "Une fenêtre surgissante sans nom",
    found: (n) =>
      `${n} ${n === 1 ? "fenêtre surgissante n’a rien qui la nomme, donc elle est annoncée" : "fenêtres surgissantes n’ont rien qui les nomme, donc elles sont annoncées"} comme « boîte de dialogue » et rien d’autre.`,
    impact:
      "Une fenêtre contextuelle couvre la page, et les utilisateurs de lecteurs d’écran ne peuvent pas entendre ce que c’est.",
  },
  "nested-interactive": {
    plain: "Un contrôle imbriqué dans un autre",
    found: (n) =>
      `${n} ${n === 1 ? "contrôle en contient un autre" : "contrôles en contiennent chacun un autre"}.`,
    impact:
      "Les lecteurs d’écran annoncent celui du dehors, donc le contrôle intérieur est hors d’atteinte.",
  },
  "presentation-role-conflict": {
    plain: "Un contrôle actif marqué comme décoration",
    found: (n) =>
      `${n} ${n === 1 ? "élément est marqué" : "éléments sont marqués"} comme à ignorer tout en restant ${n === 1 ? "atteignable et utilisable" : "atteignables et utilisables"}.`,
    impact:
      "Certains navigateurs le cachent alors aux lecteurs d’écran, et les personnes qui les utilisent ne le trouvent jamais.",
  },
  region: {
    plain: "Des zones de page sans nom dans le code",
    found: (n) =>
      `${n} ${n === 1 ? "bloc de contenu n’a" : "blocs de contenu n’ont"} ni en-tête, ni navigation, ni contenu principal, ni pied de page autour ${n === 1 ? "de lui" : "d’eux"}.`,
    impact: "Les utilisateurs de lecteurs d’écran ne peuvent pas passer devant. Ils doivent écouter toute la page à chaque visite.",
  },
  "landmark-one-main": {
    plain: "Rien ne marque le contenu principal",
    found: () =>
      `La page n’a pas de région principale indiquant où commence le contenu.`,
    impact: "Les utilisateurs de lecteurs d’écran écoutent tout le menu sur chaque page.",
  },
  tabindex: {
    plain: "L’ordre de tabulation saute d’un endroit à l’autre",
    found: (n) =>
      `${n} ${n === 1 ? "élément porte" : "éléments portent"} un numéro qui ${n === 1 ? "le place" : "les place"} en premier quand on appuie sur Tab.`,
    impact: "Les gens qui ne peuvent pas se servir d’une souris parcourent la page dans le désordre.",
  },
  "scrollable-region-focusable": {
    plain: "Zone défilante hors d’atteinte au clavier",
    found: (n) =>
      `${n} ${n === 1 ? "zone défile" : "zones défilent"} mais ${n === 1 ? "ne peut pas être atteinte" : "ne peuvent pas être atteintes"} au clavier.`,
    impact: "Sans souris, vous ne pouvez pas faire défiler ce qu’il y a dedans.",
  },

  "keyboard-mouse-only": {
    found: (n) => (n === 1 ? "Un contrôle réagit au clic, mais pas au clavier. La touche Tab ne l’atteint pas, ou Entrée et Espace n’y font rien." : "{n} contrôles réagissent au clic, mais pas au clavier. La touche Tab ne les atteint pas, ou Entrée et Espace n’y font rien.".replace("{n}", String(n))),
    research:
      "La Web Accessibility Initiative (WAI) cite les personnes aveugles et celles qui ont des tremblements des mains parmi celles qui dépendent de l’accès au clavier. La saisie vocale s’appuie aussi sur lui.",
    plain: "Un contrôle que le clavier n’atteint pas",
    impact:
      "Qui ne peut pas se servir d’une souris ne peut pas utiliser ce contrôle. Si c’est un bouton d’achat ou une étape de formulaire, la personne ne peut pas terminer.",
  },
  "keyboard-no-visible-focus": {
    found: (n) => (n === 1 ? "Quand la touche Tab atteint au moins un contrôle, ni contour ni surbrillance n’apparaît pour montrer où l’on est." : "Quand la touche Tab atteint {n} contrôles, ni contour ni surbrillance n’apparaît pour montrer où l’on est.".replace("{n}", String(n))),
    plain: "Rien ne montre où est le clavier",
    impact:
      "Les personnes qui utilisent un clavier plutôt qu’une souris ne savent pas où elles sont sur la page.",
  },
  "readability-dense-prose": {
    found: (n) => (n === 1 ? "Le texte de cette page demande à peu près un niveau universitaire. La mesure porte sur la longueur des phrases et des mots." : "{n} textes de cette page demandent à peu près un niveau universitaire. La mesure porte sur la longueur des phrases et des mots.".replace("{n}", String(n))),
    plain: "L’écriture demande un niveau universitaire",
    impact:
      "Une écriture simple aide les personnes ayant des troubles cognitifs et toutes celles qui lisent dans une deuxième langue. GOV.UK écrit pour un âge de lecture d’environ neuf ans.",
  },
  "typo-leading-for-measure": {
    found: (n) => (n === 1 ? "Sur cette page, du texte courant a trop peu d’interligne pour sa taille et la longueur de ses lignes." : "{n} blocs de texte ont trop peu d’interligne pour la longueur de leurs lignes et leur taille de caractères.".replace("{n}", String(n))),
    plain: "Lignes trop serrées les unes sur les autres",
    impact:
      "Sur de longues lignes serrées, l’œil revient sur la mauvaise ligne.",
  },
  "reading-order-mismatch": {
    found: (n) => (n === 1 ? "Dans une rangée de contrôles côte à côte, la touche Tab ne suit pas l’ordre de l’écran. La mise en page les réordonne, le code non." : "Dans {n} rangées de contrôles côte à côte, la touche Tab ne suit pas l’ordre de l’écran. La mise en page les réordonne, le code non.".replace("{n}", String(n))),
    plain: "L’ordre de tabulation contredit l’ordre visible",
    impact: "Au clavier, on atteint les éléments dans un ordre différent de celui qu’on voit. Sur un duo comme Annuler et Envoyer, on peut appuyer sur le mauvais bouton.",
  },

  "forced-colors-focus-lost": {
    found: (n) => (n === 1 ? "Sur au moins un contrôle, le repère du clavier n’est qu’une ombre ou un changement de couleur. Il disparaît donc en mode contraste élevé de Windows." : "Sur {n} contrôles, le repère du clavier n’est qu’une ombre ou un changement de couleur. Il disparaît donc en mode contraste élevé de Windows.".replace("{n}", String(n))),
    plain: "Le repère du clavier disparaît en contraste élevé",
    impact:
      "Le contraste élevé est un réglage de Windows pour les personnes malvoyantes. Il retire les ombres et les couleurs qui dessinent ce repère, et elles ne voient plus où est le clavier.",
  },
  "forced-colors-icon-lost": {
    found: (n) => (n === 1 ? "Un contrôle sans texte n’est qu’une image de fond. En mode contraste élevé de Windows, l’image disparaît et il reste une case vide." : "{n} contrôles sans texte ne sont qu’une image de fond. En mode contraste élevé de Windows, l’image disparaît et il reste des cases vides.".replace("{n}", String(n))),
    plain: "Le bouton-icône disparaît en contraste élevé",
    impact: "Le contraste élevé est un réglage de Windows pour les personnes malvoyantes. Il retire l’icône et laisse une case vide.",
  },
  "keyboard-faint-focus": {
    found: (n) => (n === 1 ? "Sur au moins un contrôle, le contour qui marque la position du clavier est trop pâle. Son contraste avec le fond reste sous 3:1, le minimum fixé par les WCAG." : "Sur {n} contrôles, le contour qui marque la position du clavier est trop pâle. Son contraste avec le fond reste sous 3:1, le minimum fixé par les WCAG.".replace("{n}", String(n))),
    plain: "Repère clavier trop pâle pour être vu",
    impact:
      "La personne au clavier ne sait pas ce qu’elle s’apprête à activer.",
  },
  "keyboard-focus-order": {
    plain: "L’ordre de tabulation revient en arrière",
    impact: "Qui navigue au clavier perd sa place à chaque saut, et peut passer à côté d’une partie de la page sans le savoir.",
    found: () => "En parcourant la page avec Tab, le clavier revient en arrière. Il arrive sur un élément placé plus haut dans la page que le précédent.",
  },
  "keyboard-focus-trap": {
    found: (n) => (n === 1 ? "À un endroit, le clavier reste bloqué quand on appuie sur Tab. Il reste sur un élément ou fait l’aller-retour entre deux, sans atteindre le reste de la page." : "À {n} endroits, le clavier reste bloqué quand on appuie sur Tab. Il reste sur un élément ou fait l’aller-retour entre deux, sans atteindre le reste de la page.".replace("{n}", String(n))),
    plain: "Le clavier reste bloqué",
    impact:
      "Les personnes qui utilisent un clavier plutôt qu’une souris arrivent ici et ne peuvent pas aller plus loin.",
  },

  // Les vérifications des noms pour lecteurs d'écran. Chacune est une carte
  // groupée dont le nombre figure dans la description du backend, d'où
  // l'absence de found().
  "sr-filename-alt": {
    found: (n) => (n === 1 ? "Au moins une image a pour description son nom de fichier." : "{n} images ont leur nom de fichier pour description.".replace("{n}", String(n))),
    plain: "Des images décrites par leur nom de fichier",
    impact:
      "Un lecteur d’écran lit le nom de fichier à voix haute, chiffres et ponctuation compris.",
  },
  "sr-vague-link-name": {
    found: (n) => (n === 1 ? "Au moins un lien n’est annoncé que par un symbole comme « → » ou par une adresse web brute. Aucun mot ne dit où il mène." : "{n} liens ne sont annoncés que par un symbole comme « → » ou par une adresse web brute. Aucun mot ne dit où ils mènent.".replace("{n}", String(n))),
    plain: "Des liens nommés « cliquez ici »",
    impact:
      "Dans la liste des liens d’un lecteur d’écran, « cliquez ici » et « en savoir plus » ne donnent rien pour choisir.",
  },
  "sr-symbol-button-name": {
    found: (n) => (n === 1 ? "Au moins un bouton n’a pour nom qu’un symbole comme « × » ou « > », sans aucun mot." : "{n} boutons n’ont pour nom qu’un symbole comme « × » ou « > », sans aucun mot.".replace("{n}", String(n))),
    plain: "Des boutons nommés par un seul symbole",
    impact:
      "Un lecteur d’écran annonce le symbole, ou rien. La personne qui écoute ne peut pas savoir ce que fait le bouton.",
  },
  "sr-vague-button-name": {
    found: (n) => (n === 1 ? "Au moins un bouton ne porte qu’un nom générique comme « More » ou « Go ». Ce nom ne dit pas ce que fait le bouton." : "{n} boutons ne portent que des noms génériques comme « More » ou « Go ». Ces noms ne disent pas ce que font les boutons.".replace("{n}", String(n))),
    plain: "Des noms de bouton qui ne disent rien",
    impact:
      "Pour le × dans le coin, la personne qui écoute entend seulement « fois, bouton ».",
  },
  "form-field-placeholder-label": {
    found: (n) => (n === 1 ? "Au moins un champ de formulaire n’a pour libellé que son texte d’exemple. Il n’y a aucun autre libellé, ni à côté ni dans le code." : "{n} champs de formulaire n’ont pour libellé que leur texte d’exemple. Il n’y a aucun autre libellé, ni à côté ni dans le code.".replace("{n}", String(n))),
    plain: "Des champs libellés par un simple texte d’exemple",
    impact:
      "L’indication disparaît dès qu’on tape, donc on ne peut pas vérifier ce qui va où.",
  },
  "component-form-autocomplete": {
    found: (n) => (n === 1 ? "Au moins un champ de données personnelles, comme le nom ou l’adresse e-mail, ne déclare pas ce qu’il demande. Navigateurs et gestionnaires de mots de passe doivent deviner." : "{n} champs de données personnelles, comme le nom ou l’adresse e-mail, n’indiquent pas au navigateur ce qu’ils demandent. Navigateurs et gestionnaires de mots de passe doivent deviner.".replace("{n}", String(n))),
    plain: "Les champs bloquent le remplissage automatique",
    impact:
      "Tout le monde retape son nom, son adresse e-mail, son adresse postale et son numéro de téléphone à la main. Avec des tremblements ou des troubles de la mémoire, c’est lent et source d’erreurs.",
  },
  "component-input-type": {
    found: (n) => (n === 1 ? "Au moins un champ d’e-mail ou de téléphone n’est pas défini comme tel dans le code." : "{n} champs d’e-mail ou de téléphone ne sont pas définis comme tels dans le code.".replace("{n}", String(n))),
    plain: "Champs e-mail définis comme texte simple",
    impact:
      "Sur téléphone, on a le clavier générique au lieu de celui avec le « @ » ou le pavé numérique.",
  },
  "component-required-cue": {
    found: (n) => (n === 1 ? "Au moins un champ obligatoire n’est signalé comme tel que dans le code. Son libellé ne dit pas « obligatoire » et ne porte pas d’astérisque." : "{n} champs obligatoires ne sont signalés comme tels que dans le code. Leurs libellés ne disent pas « obligatoire » et ne portent pas d’astérisque.".replace("{n}", String(n))),
    plain: "Champs obligatoires non signalés à l’œil",
    impact:
      "Les gens découvrent qu’un champ était obligatoire seulement quand le formulaire refuse leur envoi.",
  },
  "component-submit-clarity": {
    found: (n) => (n === 1 ? "Un formulaire semble n’avoir aucun bouton au nom clair comme « Envoyer » ou « S’inscrire »." : "{n} formulaires semblent n’avoir aucun bouton au nom clair comme « Envoyer » ou « S’inscrire ».".replace("{n}", String(n))),
    plain: "Pas de bouton d’envoi clairement libellé",
    impact:
      "Un bouton qui dit seulement « OK » ou qui n’affiche qu’une icône laisse les gens sans savoir comment finir. Certains formulaires n’ont pas de bouton.",
  },
  "component-table-no-headers": {
    found: (n) => (n === 1 ? "Au moins un tableau de plusieurs lignes et colonnes n’a aucune cellule d’en-tête." : "{n} tableaux de plusieurs lignes et colonnes n’ont aucune cellule d’en-tête.".replace("{n}", String(n))),
    plain: "Un tableau sans cellules d’en-tête",
    impact: "Un lecteur d’écran lit chaque cellule sans le nom de sa colonne ou de sa ligne, donc les valeurs ne veulent rien dire.",
  },
  "component-nav-labels": {
    found: (n) => (n === 1 ? "La page a plusieurs menus de navigation, et au moins l’un d’eux n’a pas de nom." : "La page a plusieurs menus de navigation, et {n} d’entre eux n’ont pas de nom.".replace("{n}", String(n))),
    plain: "Menus de navigation sans nom",
    impact:
      "Les utilisateurs de lecteurs d’écran entendent « navigation… navigation… » sans moyen de distinguer le menu principal des liens de pied de page.",
  },
  "component-skip-link": {
    found: (n) => (n === 1 ? "Parmi les premiers liens de la page, aucun n’est un lien « aller au contenu »." : "Sur {n} pages, parmi les premiers liens, aucun n’est un lien « aller au contenu ».".replace("{n}", String(n))),
    plain: "Pas de lien « aller au contenu »",
    impact:
      "Les personnes qui naviguent au clavier parcourent tout votre menu sur chaque page.",
  },

  "mobile-target-spacing": {
    plain: "Les cibles tactiles sont trop proches",
    found: (n) =>
      `${n} ${n === 1 ? "paire de contrôles se trouve" : "paires de contrôles se trouvent"} à moins de 8 px l’une de l’autre en largeur de téléphone. Chacun est assez grand tout seul.`,
    impact:
      "Un doigt qui vise un contrôle et tombe sur son voisin appuie ou achète la mauvaise chose.",
  },
  "consent-blocks-reader": {
    plain: "La bannière cookies bloque les lecteurs d’écran",
    found: () =>
      `La couche de consentement marque toute la page derrière elle comme masquée pour les lecteurs d’écran. Le clavier n’entre jamais dans la couche elle-même.`,
    impact:
      "Les personnes aveugles qui utilisent un lecteur d’écran n’entendent rien de la page et ne peuvent pas trouver la bannière.",
  },
  "mobile-sticky-coverage": {
    plain: "Les barres fixes couvrent l’écran du téléphone",
    found: () =>
      `Les en-têtes et bannières fixes occupent plus d’un tiers de l’écran en largeur de téléphone.`,
    impact:
      "Les barres couvrent une partie de la page, et peuvent cacher ce que le clavier a atteint.",
  },
  "mobile-horizontal-scroll": {
    found: (n) => (n === 1 ? "En largeur de téléphone, un élément dépasse du bord de l’écran et toute la page défile de côté." : "En largeur de téléphone, {n} éléments dépassent du bord de l’écran et toute la page défile de côté.".replace("{n}", String(n))),
    plain: "La page défile de côté sur téléphone",
    impact: "Il faut balayer de côté pour lire chaque ligne.",
  },
  "reflow-clipped-text": {
    found: (n) => (n === 1 ? "À 320 px de large, un texte dépasse du bord et il est coupé." : "À 320 px de large, {n} textes dépassent du bord et ils sont coupés.".replace("{n}", String(n))),
    plain: "Le texte est coupé sur les écrans étroits",
    impact:
      "Sur un petit téléphone, ou zoomé à 400 %, la fin du texte est masquée et on ne peut pas défiler jusqu’à elle.",
  },
  "mobile-tap-target": {
    found: (n) => (n === 1 ? "En largeur de téléphone, une cible tactile mesure moins de 24 px de large ou de haut. Une autre se trouve juste à côté. Un appui qui rate de peu tombe facilement sur la voisine." : "En largeur de téléphone, {n} cibles tactiles mesurent moins de 24 px de large ou de haut. Chacune en a une autre juste à côté. Un appui qui rate de peu tombe facilement sur la voisine.".replace("{n}", String(n))),
    plain: "Cibles tactiles trop petites",
    impact:
      "On rate le contrôle et il faut appuyer de nouveau. C’est pire avec de gros doigts ou des mains qui tremblent.",
  },

  "text-spacing-clipped": {
    found: (n) => (n === 1 ? "Sur cette page, du texte est coupé dès qu’on élargit l’espacement des lignes et des lettres. Les mots dépassent le bord de leur boîte et disparaissent." : "{n} éléments coupent le texte dès qu’on élargit l’espacement des lignes et des lettres. Les mots dépassent le bord de leur boîte et disparaissent.".replace("{n}", String(n))),
    plain: "Texte coupé quand l’espacement s’élargit",
    impact:
      "Beaucoup de personnes dyslexiques élargissent l’espacement pour lire. Ici les mots disparaissent derrière une boîte figée.",
  },
  "text-zoom-clipped": {
    found: (n) => (n === 1 ? "Avec une police deux fois plus grande, du texte est coupé sur cette page. Les mots dépassent le bord de leur boîte et disparaissent." : "{n} éléments coupent leur texte avec une police deux fois plus grande. Les mots dépassent le bord de leur boîte et disparaissent.".replace("{n}", String(n))),
    plain: "Texte coupé en plus grande taille",
    impact:
      "Les personnes qui ont une vue faible agrandissent le texte. Les boîtes gardent leur taille, donc les mots sont coupés.",
  },
  "text-zoom-horizontal-scroll": {
    found: (n) => (n === 1 ? "Avec une police deux fois plus grande, la page devient plus large que la fenêtre. Pour lire, il faut faire défiler de côté." : "À {n} endroits, la page dépasse de la fenêtre avec une police deux fois plus grande. Pour lire, il faut faire défiler de côté.".replace("{n}", String(n))),
    plain: "Le texte agrandi défile de côté",
    impact: "La personne qui lit doit faire défiler la page de côté à chaque ligne.",
  },

  "dark-consent-no-reject": {
    found: (n) => (n === 1 ? "La bannière cookies a un bouton pour accepter. Aucun de ses boutons ne propose de refuser, pas même « Nécessaires seulement »." : "{n} bannières cookies ont un bouton pour accepter. Aucun de leurs boutons ne propose de refuser, pas même « Nécessaires seulement ».".replace("{n}", String(n))),
    plain: "Bannière cookies sans option de refus",
    impact:
      "Le RGPD exige que refuser soit aussi simple qu’accepter. Un consentement recueilli ainsi peut être invalide.",
  },
  "dark-consent-asymmetry": {
    found: (n) => (n === 1 ? "Sur la bannière cookies, le bouton pour accepter a un fond. Celui pour refuser n’en a pas." : "Sur {n} bannières cookies, le bouton pour accepter a un fond. Celui pour refuser n’en a pas.".replace("{n}", String(n))),
    plain: "La bannière cookies minimise le refus",
    impact:
      "Une option en bouton et l’autre en simple texte pousse les gens à accepter. Les autorités vérifient ce point.",
  },
  "dark-preselected-optin": {
    found: (n) => (n === 1 ? "Une case de marketing, de newsletter ou de partage de données est déjà cochée quand la page s’ouvre." : "{n} cases de marketing, de newsletter ou de partage de données sont déjà cochées quand la page s’ouvre.".replace("{n}", String(n))),
    plain: "Case marketing cochée d’avance",
    impact:
      "Le RGPD dit qu’une case pré-cochée n’est pas un consentement. Les personnes qui ne la voient pas se retrouvent inscrites sans avoir accepté.",
  },
  "dark-confirmshaming": {
    found: (n) => (n === 1 ? "Un bouton de refus est formulé à la première personne et présente le refus comme une faute." : "{n} boutons de refus sont formulés à la première personne et présentent le refus comme une faute.".replace("{n}", String(n))),
    plain: "Un « non merci » qui culpabilise",
    impact:
      "« Non merci, je ne veux pas économiser » pousse à accepter.",
  },
  "dark-fake-scarcity": {
    found: (n) => (n === 1 ? "Une mention sur cette page annonce un stock limité ou une forte demande. Qui la lit ne peut pas vérifier si elle est vraie." : "{n} mentions sur cette page annoncent un stock limité ou une forte demande. Qui les lit ne peut pas vérifier si elles sont vraies.".replace("{n}", String(n))),
    plain: "Annonces de stock limité comme pression",
    impact:
      "Les autorités considèrent la fausse rareté comme une pratique trompeuse.",
  },
  "dark-fake-urgency": {
    found: (n) => (n === 1 ? "Une mention sur cette page presse le public, sans donner de date. Qui la lit ne peut pas vérifier si le délai est réel." : "{n} mentions sur cette page pressent le public, sans donner de date. Qui les lit ne peut pas vérifier si les délais sont réels.".replace("{n}", String(n))),
    plain: "Délais utilisés comme pression",
    impact:
      "Un compte à rebours qui repart au rechargement est une pratique trompeuse.",
  },

  "dialog-close-unlabeled": {
    found: (n) => (n === 1 ? "Au moins une fenêtre surgissante a un bouton de fermeture qui n’est qu’une croix, sans nom dans le code." : "Sur {n} fenêtres surgissantes, le bouton de fermeture n’est qu’une croix, sans nom dans le code.".replace("{n}", String(n))),
    plain: "Bouton de fermeture sans libellé",
    impact:
      "Les utilisateurs de lecteurs d’écran n’entendent que « bouton » et ne savent pas comment fermer la fenêtre.",
  },
  "dialog-keyboard-trap": {
    found: (n) => (n === 1 ? "Une fenêtre surgissante ne laisse pas sortir le clavier. Échap ne la ferme pas, et après quinze appuis sur Tab, le clavier est toujours dedans." : "{n} fenêtres surgissantes ne laissent pas sortir le clavier. Échap ne les ferme pas, et après quinze appuis sur Tab, le clavier est toujours dedans.".replace("{n}", String(n))),
    plain: "Une fenêtre qui piège le clavier",
    impact:
      "Échap ne la ferme pas et Tab ne fait que tourner dedans, donc la personne au clavier ne peut pas en sortir. Sur une bannière cookies, cela arrive avant qu’elle ait vu quoi que ce soit.",
  },
  "dialog-no-escape": {
    found: (n) => (n === 1 ? "Une fenêtre est restée ouverte quand nous avons appuyé sur Échap." : "{n} fenêtres sont restées ouvertes quand nous avons appuyé sur Échap.".replace("{n}", String(n))),
    plain: "La fenêtre ignore la touche Échap",
    impact:
      "Les personnes qui utilisent un clavier appuient d’abord sur Échap, et rien ne se passe. Tab les fait encore sortir de la fenêtre.",
  },
  "dialog-focus-not-moved": {
    found: (n) => (n === 1 ? "Une fenêtre est apparue, mais le clavier n’y est pas entré. Il est resté dehors, sur la page." : "{n} fenêtres sont apparues, mais le clavier n’est entré dans aucune. Il est resté dehors, sur la page.".replace("{n}", String(n))),
    plain: "Le clavier reste derrière une fenêtre ouverte",
    impact:
      "Les personnes aveugles qui utilisent un lecteur d’écran n’apprennent jamais qu’elle s’est ouverte. Les personnes au clavier doivent d’abord parcourir toute la page derrière elle.",
  },
  "form-changes-page": {
    found: () => "Un champ de formulaire a, de lui-même, quitté la page, ouvert une fenêtre ou déplacé le clavier ailleurs. Son étiquette ne l’annonce pas.",
    plain: "Un champ de formulaire change la page tout seul",
    impact:
      "Les personnes aveugles qui utilisent un lecteur d’écran perdent leur place sans en être averties. Celles qui utilisent le clavier sont emmenées ailleurs avant d’avoir fini de choisir.",
  },
  "keyboard-field-skipped": {
    found: (n) => (n === 1 ? "La touche Tab saute un champ de formulaire visible et utilisable." : `La touche Tab saute ${n} champs de formulaire visibles et utilisables.`),
    plain: "La touche Tab saute un champ de formulaire",
    impact:
      "Les personnes qui utilisent un clavier au lieu d’une souris ne peuvent pas le remplir. Si le champ est obligatoire, elles ne peuvent pas envoyer le formulaire.",
  },
  "color-contrast-state": {
    found: () => "Du texte perd son contraste quand la souris ou le clavier est dessus.",
    plain: "Du texte pâlit au passage de la souris",
    impact:
      "Les personnes malvoyantes perdent les mots au moment où elles vont appuyer dessus.",
  },
  "hover-content-stays-open": {
    found: () => "Au passage de la souris ou à l’arrivée du clavier, un panneau s’est ouvert sur le contenu. Échap ne l’a pas fermé.",
    plain: "Échap ne ferme pas un panneau ouvert",
    impact:
      "Les personnes qui agrandissent la page ou utilisent une loupe d’écran ne peuvent pas lire le texte caché dessous. Pour le découvrir, elles doivent déplacer la souris ou le clavier.",
  },
  "dialog-focus-lost-on-close": {
    found: (n) => (n === 1 ? "Une fenêtre s’est fermée avec Échap, mais ensuite le clavier n’était plus sur aucun élément. Il est retombé sur la page entière." : "{n} fenêtres se sont fermées avec Échap, mais ensuite le clavier n’était plus sur aucun élément. Il est retombé sur la page entière.".replace("{n}", String(n))),
    plain: "Le clavier repart du début après la fenêtre",
    impact: "Les personnes qui utilisent le clavier au lieu de la souris sont renvoyées en haut de la page. Les personnes aveugles avec un lecteur d’écran ne savent plus où elles sont.",
  },
  "dialog-no-close": {
    found: (n) => (n === 1 ? "Au moins une fenêtre n’a pas de bouton de fermeture reconnaissable. Aucun bouton à l’intérieur n’a de nom comme « Fermer », ni de signe « × » en texte." : "{n} fenêtres n’ont pas de bouton de fermeture reconnaissable. Aucun bouton à l’intérieur n’a de nom comme « Fermer », ni de signe « × » en texte.".replace("{n}", String(n))),
    plain: "Pas de bouton de fermeture visible",
    impact: "Si cliquer à côté est la seule sortie, les personnes qui naviguent au clavier restent coincées derrière.",
  },
  "dialog-missing-role": {
    found: (n) => (n === 1 ? "Au moins une surcouche se pose sur la page comme une fenêtre surgissante. Le code ne la signale pas comme boîte de dialogue." : "{n} surcouches se posent sur la page comme des fenêtres surgissantes. Le code ne les signale pas comme boîtes de dialogue.".replace("{n}", String(n))),
    plain: "Fenêtre surgissante non annoncée comme telle",
    impact:
      "Les lecteurs d’écran n’annoncent pas son ouverture, et les gens tabulent droit dans la page cachée derrière.",
  },
  "dialog-missing-name": {
    found: (n) => (n === 1 ? "Au moins une fenêtre n’a pas de nom dans le code. Un lecteur d’écran n’y trouve aucun titre à annoncer." : "{n} fenêtres n’ont pas de nom dans le code. Un lecteur d’écran n’y trouve aucun titre à annoncer.".replace("{n}", String(n))),
    plain: "La fenêtre ne dit pas à quoi elle sert",
    impact:
      "À son ouverture, un lecteur d’écran dit seulement « boîte de dialogue ». Le visiteur ne peut pas savoir ce qu’elle demande ni pourquoi.",
  },

  "markup-validation": {
    found: (n) => (n === 1 ? "Un validateur signale que le code source de cette page n’est pas du HTML valide." : "Un validateur signale {n} endroits où le code source de cette page n’est pas du HTML valide.".replace("{n}", String(n))),
    plain: "HTML non valide dans la page",
    impact:
      "Chaque navigateur répare l’erreur à sa façon, donc la page peut fonctionner dans un navigateur et casser dans un autre.",
  },

  "motion-marquee": {
    found: (n) => (n === 1 ? "Du texte défile sur la page comme un bandeau d’actualités. Il utilise l’élément HTML obsolète « marquee », qui n’offre aucune pause." : "À {n} endroits, du texte défile sur la page comme un bandeau d’actualités. Il utilise l’élément HTML obsolète « marquee », qui n’offre aucune pause.".replace("{n}", String(n))),
    plain: "Texte défilant impossible à arrêter",
    impact:
      "Un texte qui bouge est difficile à lire pour tout le monde. Pour qui a des troubles de l’attention ou de l’équilibre, il est inutilisable.",
  },
  "motion-autoplay-media": {
    found: (n) => (n === 1 ? "Au moins une vidéo est réglée pour démarrer toute seule. Ses commandes intégrées pour l’arrêter ne sont pas affichées." : "{n} vidéos sont réglées pour démarrer toutes seules. Leurs commandes intégrées pour les arrêter ne sont pas affichées.".replace("{n}", String(n))),
    plain: "Un média se lance tout seul",
    impact: "Personne ne peut l’arrêter. C’est déroutant, et cela se superpose à la voix du lecteur d’écran.",
  },
  "motion-infinite-no-reduced-motion": {
    found: (n) => (n === 1 ? "Au moins une animation tourne en boucle sans fin. La mise en forme de la page ne l’arrête pas, même avec le réglage « moins d’animations »." : "{n} animations tournent en boucle sans fin. La mise en forme de la page ne les arrête pas, même avec le réglage « moins d’animations ».".replace("{n}", String(n))),
    plain: "L’animation ignore le réglage « moins d’animations »",
    impact:
      "Un mouvement constant détourne l’attention du contenu. Pour les personnes ayant des troubles de l’équilibre, il peut donner des vertiges ou des nausées.",
  },

  "typo-caps-letterspacing": {
    found: (n) => (n === 1 ? "Du texte en capitales n’a pas, ou presque pas, d’espace en plus entre les lettres." : "À {n} endroits, du texte en capitales n’a pas, ou presque pas, d’espace en plus entre les lettres.".replace("{n}", String(n))),
    plain: "Capitales sans espacement des lettres",
    impact:
      "Sans un peu d’espace en plus, les capitales se collent et les titres deviennent difficiles à parcourir.",
  },
  "typo-lowercase-letterspaced": {
    found: (n) => (n === 1 ? "Une partie du texte courant a un espace ajouté entre les minuscules." : "{n} blocs de texte courant ont un espace ajouté entre les minuscules.".replace("{n}", String(n))),
    plain: "Espace forcé entre les lettres",
    impact: "Un espace ajouté entre les minuscules casse les formes de mots que les gens reconnaissent.",
  },
  "typo-negative-letterspacing": {
    found: (n) => (n === 1 ? "Sur cette page, du texte est plus serré que ne le prévoit la police. Les lettres peuvent se toucher." : "À {n} endroits de cette page, du texte est plus serré que ne le prévoit la police. Les lettres peuvent se toucher.".replace("{n}", String(n))),
    plain: "Lettres serrées jusqu’à se toucher",
    impact:
      "Des lettres à l’étroit se confondent entre elles, surtout en petit corps ou pour les personnes malvoyantes.",
  },
  "typo-line-length-long": {
    found: (n) => (n === 1 ? "Sur cette page, du texte courant est composé en lignes de plus de 90 caractères en moyenne." : "À {n} endroits de cette page, les lignes du texte courant dépassent 90 caractères en moyenne.".replace("{n}", String(n))),
    plain: "Les lignes sont trop longues",
    impact: "Passé environ 75 caractères par ligne, l’œil perd sa place en revenant au début.",
  },
  "typo-line-length-short": {
    found: (n) => (n === 1 ? "Sur cette page, du texte courant est composé en lignes de moins de 25 caractères en moyenne." : "À {n} endroits de cette page, les lignes du texte courant font moins de 25 caractères en moyenne.".replace("{n}", String(n))),
    plain: "Lignes coupées trop court",
    impact:
      "Quand presque chaque expression passe à la ligne, le texte est plus difficile à lire.",
  },
  "typo-justified-no-hyphens": {
    found: (n) => (n === 1 ? "Sur cette page, du texte courant est justifié sans césure automatique." : "À {n} endroits de cette page, du texte courant est justifié sans césure automatique.".replace("{n}", String(n))),
    plain: "Texte justifié sans césure",
    impact:
      "Sans césure, le texte justifié laisse des écarts irréguliers entre les mots.",
  },
  "typo-font-size-small": {
    found: (n) => (n === 1 ? "Sur cette page, du texte courant fait moins de 13 pixels." : "À {n} endroits de cette page, du texte courant fait moins de 13 pixels.".replace("{n}", String(n))),
    plain: "Texte courant très petit",
    impact:
      "Un petit texte est difficile à lire sur un téléphone, dans une lumière faible, à bout de bras ou avec une vue imparfaite.",
  },
  "typo-typeface-count": {
    found: (n) => (n === 1 ? "Cette page prévoit plus de quatre polices de caractères différentes pour son texte." : "Cette page prévoit plus de quatre polices de caractères différentes pour son texte. La vérification l’a relevé {n} fois.".replace("{n}", String(n))),
    plain: "Trop de polices de caractères",
    impact:
      "Plus de deux ou trois polices donne à la page un air brouillon.",
  },

  "typo-underline-nonlink": {
    found: (n) => (n === 1 ? "Sur cette page, du texte souligné n’est pas un lien." : "À {n} endroits de cette page, du texte souligné n’est pas un lien.".replace("{n}", String(n))),
    plain: "Texte souligné qui n’est pas un lien",
    impact: "Un soulignement se lit comme un lien, donc les gens cliquent sur du texte qui ne mène nulle part.",
  },
  "typo-italic-body": {
    found: (n) => (n === 1 ? "Sur cette page, du texte courant est en italique par paragraphes entiers, pas seulement sur quelques mots." : "À {n} endroits de cette page, du texte courant est en italique par paragraphes entiers, pas seulement sur quelques mots.".replace("{n}", String(n))),
    plain: "Des passages entiers en italique",
    impact:
      "Les lettres penchées sont difficiles à lire au-delà de quelques mots, plus encore en cas de dyslexie ou de vue faible.",
  },
  "typo-allcaps-block": {
    found: (n) => (n === 1 ? "Sur cette page, du texte courant de 60 caractères ou plus est entièrement en capitales." : "À {n} endroits de cette page, du texte courant de 60 caractères ou plus est entièrement en capitales.".replace("{n}", String(n))),
    plain: "Longs passages EN CAPITALES",
    impact:
      "Les capitales effacent les formes de mots qui nous servent à lire. Les lire est lent et fatigant, surtout pour les personnes dyslexiques.",
  },
  "typo-thin-weight": {
    found: (n) => (n === 1 ? "Sur cette page, du texte courant est réglé sur une graisse très fine : 200 ou moins. La graisse normale est 400." : "À {n} endroits de cette page, du texte courant est réglé sur une graisse très fine : 200 ou moins. La graisse normale est 400.".replace("{n}", String(n))),
    plain: "Texte courant en graisse fine",
    impact:
      "Les traits fins s’effacent sur les écrans bon marché, au soleil, et les personnes à la vue faible les manquent en premier, même quand le contraste est suffisant.",
  },
  "nav-name-inconsistent": {
    plain: "Le même lien sous plusieurs noms",
    impact: "Qui a appris un nom ne trouve pas le lien sous l’autre.",
    found: (n) => (n === 1 ? "Un lien du menu change de nom selon la page analysée, alors qu’il mène toujours au même endroit. Les simples écarts de majuscules ou d’espaces n’ont pas été comptés." : "{n} liens du menu changent de nom selon la page analysée, alors que chacun mène toujours au même endroit. Les simples écarts de majuscules ou d’espaces n’ont pas été comptés.".replace("{n}", String(n))),
  },
  "color-contrast-mobile": {
    plain: "Texte trop pâle sur téléphone",
    impact: "Sur un téléphone en plein jour, un texte pâle est difficile à lire, même avec une bonne vue.",
    found: () => "À la largeur d’un téléphone, du texte de cette page passe sous le contraste requis, ce qui n’est pas le cas sur ordinateur.",
  },
  "color-contrast-dark": {
    plain: "Texte trop pâle en mode sombre",
    impact: "Qui utilise le mode sombre reçoit la version pâle.",
    found: () => "Dans le thème sombre de la page, du texte passe sous le contraste requis, ce qui n’est pas le cas dans le thème clair.",
  },
  "nav-order-inconsistent": {
    plain: "Le menu change d’ordre",
    impact: "Qui compte ses appuis sur Tab ou retient la position d’une entrée tombe à côté sur la page suivante. Avec une loupe d’écran, qui ne montre qu’une partie de la page, il faut relire le menu chaque fois.",
    found: (n) => (n === 1 ? "Une page présente les mêmes liens de menu dans un ordre différent de celui de la première page analysée. Seuls les liens présents sur les deux pages ont été comparés." : "{n} pages présentent les mêmes liens de menu dans un ordre différent de celui de la première page analysée. Chaque fois, seuls les liens présents sur les deux pages ont été comparés.".replace("{n}", String(n))),
  },
  "keyboard-positive-tabindex-advisory": {
    plain: "Ordre de tabulation fixé par numéro",
    impact: "Qui navigue au clavier saute d’un endroit à l’autre, dans un ordre qui n’a pas de sens.",
    found: (n) => (n === 1 ? "Au moins un contrôle reçoit sa place dans l’ordre de tabulation par un numéro. Sur la partie que nous avons parcourue avec Tab, le clavier n’est jamais revenu en arrière." : "{n} contrôles reçoivent leur place dans l’ordre de tabulation par un numéro. Sur la partie que nous avons parcourue avec Tab, le clavier n’est jamais revenu en arrière.".replace("{n}", String(n))),
  },
  "activation-stale-state": {
    plain: "Un contrôle annonce l’état précédent",
    impact: "Un lecteur d’écran dit « réduit » quand le panneau est ouvert, ou « désactivé » quand l’interrupteur est en marche.",
    found: (n) => (n === 1 ? "L’analyse a activé au moins un contrôle, et la page a visiblement réagi. Mais un lecteur d’écran annonce toujours l’état précédent." : "L’analyse a activé des contrôles de {n} types différents, et la page a visiblement réagi. Mais un lecteur d’écran annonce toujours l’état précédent.".replace("{n}", String(n))),
  },
  "control-faint-boundary": {
    plain: "Bordures des contrôles trop pâles",
    impact: "Avec une vue faible, ou en plein soleil, les bords des cases disparaissent.",
    found: (n) => (n === 1 ? "Au moins un contrôle a une bordure qui se détache trop peu de ce qui l’entoure. L’analyse a mesuré un contraste inférieur au minimum de 3:1." : "Les bordures de {n} contrôles se détachent trop peu de ce qui les entoure. L’analyse a mesuré un contraste inférieur au minimum de 3:1.".replace("{n}", String(n))),
  },
};

export const FIXES_FR: Record<string, string | string[]> = {
  "reflow-height-unreachable": ["Laissez le panneau défiler à l'intérieur, ou ne le fixez pas dans une fenêtre basse.", "Placez ses boutons au-dessus du long texte pour qu'ils restent visibles."],
  "reflow-height-pinned": ["Ne fixez pas les barres du haut et du bas quand la fenêtre est basse.", "Ou laissez l'en-tête disparaître au défilement et revenir quand on remonte."],
  "reflow-height-pinned-advisory": "Ne fixez pas les barres dans une fenêtre basse.",
  "contrast-over-image": ["Placez un fond plein ou semi-transparent derrière le texte.", "Ou assombrissez l'image sous le texte, ou sortez le texte de l'image."],
  "form-error-silent": ["Dites en mots, à côté de chaque champ, ce qui manque.", "Marquez le champ comme invalide, reliez-lui le message et amenez le clavier sur la première erreur."],
  "keyboard-mouse-only": [
    "Faites-en un vrai bouton ou un vrai lien.",
    "Testez-le en posant la souris et en parcourant la page avec Tab.",
  ],
  "keyboard-faint-focus": [
    "Rendez le contour du clavier plus foncé et plus épais.",
    "Vérifiez-le sur chaque fond où il se pose.",
  ],
  "timing-meta-refresh": [
    "Retirez le rechargement automatique de la page.",
    "S’il faut rafraîchir, donnez un bouton aux gens et laissez-les choisir le moment.",
  ],
  "aria-prohibited-attr": [
    "Mettez les mots dans l’élément lui-même, là où ils seront lus.",
    "Quand ce n’est pas possible, utilisez un élément fait pour porter un libellé.",
  ],
  "aria-required-parent": "Remettez chaque morceau dans le contrôle auquel il appartient.",
  "landmark-no-duplicate-main": [
    "Gardez une seule zone de contenu principal par page.",
    "Marquez les autres comme des sections ordinaires.",
  ],
  "landmark-banner-is-top-level":
    "Sortez l’en-tête du site au premier niveau de la page.",
  "svg-img-alt": [
    "Écrivez une courte description pour chaque icône qui porte du sens.",
    "Masquez plutôt aux lecteurs d’écran celles qui sont purement décoratives.",
  ],
  "meta-viewport-large": [
    "Retirez le réglage qui bride le zoom.",
    "Laissez la page s’agrandir à au moins cinq fois sa taille normale.",
  ],
  "aria-dialog-name":
    "Donnez à la fenêtre un nom qui dit à quoi elle sert.",
  "nested-interactive": [
    "Sortez le contrôle intérieur.",
    "Quand les deux sont nécessaires, mettez-les côte à côte au lieu de l’un dans l’autre.",
  ],
  "presentation-role-conflict":
    "Retirez le marquage qui présente ceci comme une décoration.",
  "keyboard-no-visible-focus": [
    "Montrez un contour net autour de ce sur quoi le clavier se trouve.",
    "Faites-le d’au moins 2px d’épaisseur, avec un contraste de 3:1 avec les couleurs autour.",
    "Ne retirez jamais un contour sans en mettre un plus fort à sa place.",
  ],
  "readability-dense-prose": [
    "Ramenez les phrases à quinze ou vingt mots environ.",
    "Remplacez les mots techniques par des mots de tous les jours.",
    "Découpez les longs paragraphes, et servez-vous de titres et de listes.",
  ],
  "reading-order-mismatch": [
    "Faites correspondre l’ordre du code à ce que les gens voient.",
    "Déplacez le contenu lui-même plutôt que de modifier l’ordre de tabulation pour compenser.",
  ],
  "forced-colors-focus-lost": [
    "Testez la page en mode contraste élevé de Windows.",
    "Laissez le contour du clavier prendre la couleur du système plutôt qu’une couleur figée.",
  ],
  "forced-colors-icon-lost": [
    "Testez la page en mode contraste élevé de Windows.",
    "Donnez aux boutons réduits à une icône une vraie bordure ou du texte, pour qu’ils restent visibles dans ce mode.",
  ],
  "keyboard-focus-order": "Demandez à votre équipe de développement que l’ordre de tabulation suive celui de la page. En général, le CSS réordonne le contenu à l’écran seulement, ou un script déplace la position du clavier.",
  "keyboard-focus-trap": [
    "Assurez-vous que Tab peut toujours avancer, et qu’Échap sort toujours.",
    "Testez-le en posant la souris et en n’utilisant que le clavier.",
  ],
  "sr-filename-alt": [
    "Remplacez chaque nom de fichier par une phrase qui dit ce que montre l’image.",
    "Laissez la description vide pour les images purement décoratives, pour que les lecteurs d’écran les sautent.",
  ],
  "sr-vague-link-name": [
    "Nommez chaque lien d’après sa destination. « Voir les tarifs », pas « cliquez ici ».",
    "Les mots visibles peuvent rester courts. Votre développeur peut ajouter le nom complet de façon invisible, pour les lecteurs d’écran seulement.",
  ],
  "sr-symbol-button-name": [
    "Donnez à chaque bouton le nom de son action : « Fermer », « Diapositive suivante », « Rechercher », « Lire ».",
    "L’aspect en icône seule peut rester : les mots s’ajoutent de façon invisible, pour les lecteurs d’écran seulement.",
  ],
  "sr-vague-button-name": [
    "Donnez à chaque bouton le nom de son action : « Fermer », « Diapositive suivante », « Rechercher », « Lire ».",
    "L’aspect en icône seule peut rester : les mots s’ajoutent de façon invisible, pour les lecteurs d’écran seulement.",
  ],
  "form-field-placeholder-label": [
    "Donnez à chaque champ un libellé visible, relié au champ dans le code.",
    "Gardez le texte d’exemple comme modèle de format, jamais comme seul libellé.",
  ],
  "component-form-autocomplete":
    "Indiquez pour chaque champ ce qu’il recueille, pour que navigateurs et gestionnaires de mots de passe le remplissent.",
  "component-input-type": "Dites à la page quels champs contiennent une adresse e-mail et lesquels un numéro de téléphone.",
  "component-required-cue": [
    "Signalez les champs obligatoires à l’œil, pas seulement dans le code.",
    "Le mot « obligatoire » à côté du libellé suffit.",
  ],
  "component-submit-clarity":
    "Donnez au formulaire un seul bouton clairement libellé qui dit ce qu’il fait, comme « Envoyer la demande ».",
  "component-table-no-headers": [
    "Marquez la ligne du haut comme cellules d’en-tête, et la première colonne aussi si les lignes ont des noms.",
    "Si le tableau ne sert qu’à la mise en page, marquez-le comme n’étant pas un tableau de données.",
  ],
  "component-nav-labels": "Nommez chaque menu d’après ce qu’il contient, comme « Menu principal » ou « Liens du pied de page ».",
  "component-skip-link": [
    "Ajoutez tout en haut un lien qui saute directement au contenu principal.",
    "Faites-le apparaître quand le clavier l’atteint.",
  ],
  "mobile-target-spacing":
    "Mettez un peu d’espace entre les boutons et les liens, pour qu’un pouce ne puisse pas en toucher deux à la fois.",
  "consent-blocks-reader": [
    "Amenez le clavier dans la bannière dès qu’elle s’ouvre.",
    "Gardez-le là jusqu’à ce qu’un choix soit fait. Seulement alors la page derrière peut être masquée.",
    "Ou cessez de masquer la page : une bannière en bas n’en a pas besoin.",
  ],
  "mobile-sticky-coverage": [
    "Réduisez les barres fixées en haut et en bas sur téléphone.",
    "Laissez l’essentiel de l’écran au contenu.",
  ],
  "mobile-horizontal-scroll": [
    "Laissez le contenu se réagencer à la largeur de l’écran.",
    "Cherchez une largeur figée ou une image trop grande qui élargit la page.",
  ],
  "reflow-clipped-text": [
    "Laissez les mots longs passer à la ligne au bord de l’écran.",
    "Retirez les largeurs figées et les réglages qui empêchent le retour à la ligne.",
  ],
  "mobile-tap-target":
    "Faites les boutons et les liens au moins aussi grands qu’un bout de doigt, et laissez de la place autour.",
  "text-spacing-clipped": [
    "Laissez les boîtes grandir avec le texte qu’elles contiennent.",
    "C’est en général une hauteur figée qui coupe les mots.",
  ],
  "text-zoom-clipped": [
    "Laissez les conteneurs grandir quand on agrandit le texte.",
    "Vérifiez la page avec un texte deux fois plus grand que la normale.",
  ],
  "text-zoom-horizontal-scroll": "Laissez la page se réagencer quand le texte est agrandi.",
  "dark-consent-no-reject":
    "Mettez une option de refus sur la bannière cookies, aussi facile à trouver que celle qui accepte.",
  "dark-consent-asymmetry": "Donnez à accepter et à refuser la même taille et le même style.",
  "dark-preselected-optin": "Laissez décochées les cases de marketing et de partage.",
  "dark-confirmshaming":
    "Formulez le refus simplement, comme « Non merci », sans rien qui fasse la leçon.",
  "dark-fake-scarcity": [
    "N’affichez des chiffres de stock et de demande que là où ils sont vrais et à jour.",
    "Retirez tout chiffre qui n’est pas lu depuis de vraies données.",
  ],
  "dark-fake-urgency": [
    "Ne lancez un compte à rebours que là où la date limite est réelle.",
    "Retirez tout minuteur qui repart de zéro au rechargement de la page.",
  ],
  "dialog-close-unlabeled":
    "Donnez un nom au bouton de fermeture, par exemple « Fermer ».",
  "dialog-keyboard-trap": [
    "Laissez Tab tourner dans la fenêtre tant qu’elle est ouverte.",
    "Laissez Échap la fermer et rendre la main à la page.",
  ],
  "dialog-no-escape": "Laissez la touche Échap fermer la fenêtre.",
  "dialog-focus-not-moved":
    "À l’ouverture de la fenêtre, amenez-y le clavier.",
  "form-changes-page": [
    "Laissez le champ recevoir la réponse, et ajoutez un bouton qui agit.",
    "Si le champ doit agir tout de suite, dites-le dans son étiquette.",
  ],
  "keyboard-field-skipped": "Retirez tabindex=\"-1\" du champ.",
  "color-contrast-state": "Donnez aux couleurs du survol et du clavier la même force qu’aux couleurs ordinaires.",
  "hover-content-stays-open": "Laissez la touche Échap fermer le panneau sans déplacer la souris ni le clavier.",
  "dialog-focus-lost-on-close": "À la fermeture de la fenêtre, renvoyez le clavier sur le bouton ou le lien qui l’a ouverte.",
  "dialog-no-close": [
    "Donnez à chaque fenêtre un bouton de fermeture visible.",
    "Laissez Échap la fermer aussi.",
  ],
  "dialog-missing-role": [
    "Marquez la fenêtre surgissante comme une boîte de dialogue dans le code.",
    "Donnez-lui un nom qui dit à quoi elle sert.",
    "Gardez le clavier dedans tant qu’elle est ouverte, et rendez-le à la fermeture.",
  ],
  "dialog-missing-name": "Donnez à la fenêtre un titre ou un nom qui dit à quoi elle sert.",
  "markup-validation": "Passez la page au validateur du W3C et corrigez ce qu’il signale.",
  "motion-marquee": [
    "Remplacez le bandeau défilant par un texte qui reste immobile.",
    "S’il doit bouger, donnez aux gens un moyen de le mettre en pause.",
  ],
  "motion-autoplay-media": [
    "Empêchez le son et la vidéo de démarrer tout seuls.",
    "Si quelque chose doit se lancer, gardez-le sous trois secondes ou ajoutez un bouton d’arrêt.",
  ],
  "motion-infinite-no-reduced-motion": [
    "Respectez le réglage par lequel les gens demandent moins d’animations.",
    "Les animations doivent s’arrêter, ou devenir un simple fondu, quand il est activé.",
  ],
  "typo-caps-letterspacing":
    "Ajoutez un peu d’espace entre les lettres des titres en capitales.",
  "typo-lowercase-letterspaced": "Retirez l’espacement des lettres ajouté au texte ordinaire.",
  "typo-negative-letterspacing": "Cessez de serrer les lettres les unes contre les autres.",
  "typo-justified-no-hyphens": [
    "Alignez le texte à gauche plutôt que de le justifier.",
    "S’il doit être justifié, activez la césure.",
  ],
  "typo-typeface-count": [
    "Tenez-vous-en à deux polices, trois au plus.",
    "Variez par la graisse et la taille plutôt que par une police de plus.",
  ],
  "typo-underline-nonlink": [
    "Gardez le soulignement pour les liens seulement.",
    "Servez-vous du gras ou de l’italique pour mettre en valeur.",
  ],
  "typo-italic-body": "Composez les longs passages en romain, et gardez l’italique pour une expression à la fois.",
  "typo-allcaps-block": [
    "Composez les longs passages en minuscules ordinaires.",
    "Gardez les capitales pour de courts libellés.",
  ],
  "typo-thin-weight": "Composez le texte courant dans une graisse normale.",

  "aria-allowed-role": [
    "Utilisez l’élément conçu pour cet usage.",
    "Prenez un élément bouton pour un bouton et un élément de navigation pour la navigation.",
  ],
  "aria-allowed-attr":
    "Retirez les réglages qui n’ont pas leur place sur ce type d’élément, ou changez-le pour un élément qui les accepte.",
  "aria-required-children": [
    "Placez à l’intérieur les éléments promis : une liste a besoin d’entrées de liste, un menu d’entrées de menu.",
    "Si le contenu n’est pas vraiment une liste ou un menu, retirez ce marquage du conteneur.",
  ],
  "landmark-unique": "Nommez chaque zone d’après ce qu’elle contient, comme « Menu principal » ou « Liens du pied de page ».",
  "landmark-no-duplicate-banner": [
    "Gardez un seul en-tête de site, au premier niveau de la page.",
    "Transformez les autres en conteneurs ordinaires.",
  ],
  "landmark-no-duplicate-contentinfo": [
    "Gardez un seul pied de page, au premier niveau de la page.",
    "Transformez les autres en conteneurs ordinaires.",
  ],
  "landmark-contentinfo-is-top-level":
    "Sortez le pied de page au premier niveau de la page.",
  "skip-link": [
    "Pointez le lien d’évitement vers le contenu principal, et vérifiez que cette cible existe.",
    "Assurez-vous que le clavier y atterrit quand le lien est utilisé.",
  ],
  "component-skip-link-dead": [
    "Pointez le lien d’évitement vers le contenu principal, et vérifiez que cette cible existe.",
    "Assurez-vous que le clavier y atterrit quand le lien est utilisé.",
  ],
  "image-redundant-alt":
    "Laissez vide la description de l’image quand le texte à côté dit déjà la même chose.",
  "color-contrast": [
    "Foncez le texte, ou éclaircissez ce qui se trouve derrière.",
    "Un texte ordinaire demande un rapport de contraste d’au moins 4,5:1.",
    "Un grand texte, environ 24 px ou 19 px en gras, demande 3:1.",
  ],
  "image-alt": [
    "Écrivez une courte description pour chaque image qui porte du sens.",
    "Dites ce qu’elle montre, pas que c’est une image.",
    "Laissez la description vide pour les images purement décoratives.",
  ],
  "input-image-alt":
    "Décrivez ce que fait le bouton-image, comme « Rechercher », plutôt que ce à quoi il ressemble.",
  "link-name": [
    "Mettez des mots lisibles dans chaque lien.",
    "Pour un lien-icône, ajoutez un libellé qui dit où il mène, pas à quoi il ressemble.",
    "Quand le lien affiche déjà des mots, gardez ces mots exacts dans le libellé.",
  ],
  "link-text-vague": [
    "Écrivez un texte de lien qui a du sens lu tout seul.",
    "« Lire les changements de tarifs 2026 » plutôt que « En savoir plus ».",
    "Pour garder la version courte à l’écran, ajoutez la formulation complète en libellé.",
  ],
  "label-content-name-mismatch": [
    "Gardez les mots affichés sur le contrôle dans son nom dans le code.",
    "Commencez le nom par ces mots exacts, puis ajoutez le reste.",
  ],
  "button-name": [
    "Donnez à chaque bouton des mots qui disent ce qu’il fait.",
    "Pour un bouton-icône, ajoutez un libellé qui décrit l’action.",
    "Quand le bouton affiche déjà des mots, gardez ces mots exacts dans le libellé.",
  ],
  label: [
    "Donnez à chaque champ un libellé visible qui dit ce qu’on y met.",
    "Vérifiez qu’un clic sur le libellé place le curseur dans son champ.",
  ],
  "select-name": [
    "Donnez à la liste déroulante un libellé visible qui dit ce qu’elle sert à choisir.",
    "Quand il n’y a pas la place, ajoutez plutôt un nom pour les lecteurs d’écran.",
  ],
  "document-title":
    "Donnez à la page un titre qui la décrit.",
  "html-has-lang":
    "Indiquez à la page dans quelle langue elle est écrite.",
  "html-lang-valid":
    "Corrigez le réglage de langue de la page avec un vrai code de langue, comme fr pour le français ou de pour l’allemand.",
  "heading-order": "Employez les titres dans l’ordre, sans sauter de niveau.",
  "page-has-heading-one": "Ajoutez un titre principal près du haut qui dit de quoi parle la page.",
  "empty-heading": "Mettez du texte dans le titre, ou retirez la balise de titre vide.",
  "link-in-text-block":
    "Donnez aux liens dans le texte un second repère visuel en plus de la couleur, en général un soulignement.",
  "meta-viewport":
    "Retirez le réglage qui bloque le zoom.",
  "frame-title":
    "Donnez à chaque cadre intégré un nom qui dit ce qu’il contient, comme « Plan d’accès ».",
  "duplicate-id-active": "Donnez à chaque contrôle son propre nom dans le code. Deux contrôles ne peuvent pas partager le même.",
  list: "Codez les vraies listes comme des listes, chaque entrée dans la même liste.",
  listitem: "Mettez chaque entrée de liste dans une liste.",
  "aria-required-attr": [
    "Donnez au composant l’état qu’il prétend avoir.",
    "Indiquez dans le code s’il est coché ou non, ouvert ou fermé.",
    "Un composant qui annonce une valeur sur une échelle doit aussi indiquer cette valeur.",
  ],
  "aria-hidden-focus": "Soit vous le montrez aux lecteurs d’écran, soit vous empêchez aussi le clavier de l’atteindre.",
  region:
    "Mettez chaque partie de la page dans une zone nommée : en-tête, navigation, contenu principal, pied de page.",
  "landmark-one-main":
    "Marquez le contenu principal de la page comme sa zone principale, et n’en mettez qu’une par page.",
  tabindex:
    "Demandez à votre équipe de développement de retirer les numéros qui fixent l’ordre de tabulation à la main.",
  "scrollable-region-focusable":
    "Faites que le clavier puisse atteindre la zone défilante, pour que les flèches la fassent défiler.",
  "keyboard-positive-tabindex-advisory": "Demandez à votre équipe de développement de retirer les numéros qui fixent l’ordre de tabulation à la main.",
  "nav-name-inconsistent": "Donnez à chaque lien du menu un seul nom, « Panier » ou « Mes achats », et gardez-le sur toutes les pages.",
  "color-contrast-mobile": [
    "Cherchez le style de largeur de téléphone qui change la couleur du texte ou du fond.",
    "Vérifiez cette paire avec la même règle : un texte ordinaire demande au moins 4,5:1.",
  ],
  "color-contrast-dark": [
    "Vérifiez les couleurs de texte et de fond de la palette sombre comme celles de la claire.",
    "Un texte ordinaire demande au moins 4,5:1 dans les deux thèmes.",
  ],
  "nav-order-inconsistent": "Gardez les liens du menu dans le même ordre sur toutes les pages. Une page peut afficher moins de liens, mais ceux qu’elle partage avec les autres ne doivent pas changer de place.",
  "activation-stale-state": "Faites en sorte que chaque contrôle annonce son nouvel état dès qu’il change : déplié ou réduit, activé ou désactivé.",
  "control-faint-boundary": "Foncez les bordures des champs et des boutons. Elles demandent un rapport de contraste d’au moins 3:1 avec ce qui se trouve derrière. Votre équipe de design peut en général toutes les corriger d’une seule modification du style commun.",
};

export const UNDECIDED_FR: Record<string, { what: string; ask: string }> = {
  "form-error-unlinked": {
    what: "Un formulaire affiche une erreur après un envoi vide, sans la relier au champ. Rien n'a été envoyé au site.",
    ask: "Demandez à votre développeur de marquer chaque champ en erreur comme invalide. Reliez le message avec aria-describedby pour qu'ils soient lus ensemble.",
  },
  "form-error-unannounced": {
    what: "Un formulaire affiche des erreurs sans y amener le clavier ni les annoncer. Rien n'a été envoyé au site.",
    ask: "Demandez à votre équipe de développement d’amener le clavier sur la première erreur ou sur une liste des erreurs au-dessus du formulaire. Faire lire les messages à voix haute dès qu’ils apparaissent convient aussi.",
  },
  "media-embed-no-captions": {
    what: "Une vidéo YouTube ou Vimeo intégrée n'a aucun sous-titre, selon son propre site. Une vidéo muette n'en a pas besoin.",
    ask: "Lancez-la. Si quelqu'un parle, ajoutez des sous-titres dans le compte de la vidéo, corrigés par une personne.",
  },
  "media-embed-auto-captions": {
    what: "Une vidéo YouTube ou Vimeo intégrée n'a que des sous-titres automatiques, selon son propre site. Ils se trompent souvent sur les noms et les chiffres.",
    ask: "Lancez-la avec les sous-titres. S'ils se trompent, corrigez-les dans le compte de la vidéo, ou téléversez un fichier de sous-titres.",
  },
  "color-contrast": {
    what: "Du texte posé sur une photo, une vidéo ou un dégradé. Son contraste change d’un point à l’autre, donc la vérification n’a pas pu lui donner une seule valeur.",
    ask: "Demandez à votre designer de vérifier chaque texte là où l’image derrière est la plus claire. Le texte courant demande un contraste de 4,5:1, le grand texte 3:1. Là où il manque, placez un aplat ou un voile sombre derrière les mots.",
  },
  "link-in-text-block": {
    what: "Des liens dans des paragraphes signalés par leur seule couleur, sans soulignement. La vérification n’a pas pu mesurer si leur couleur se distingue assez du texte autour.",
    ask: "Demandez à votre designer de souligner ces liens. Un écart de couleur de 3:1 avec le texte autour convient aussi, si le lien se souligne sous la souris ou le clavier.",
  },
  "video-caption": {
    what: "Une vidéo sur la page. La vérification ne peut pas la lire, donc elle ne peut pas contrôler les sous-titres.",
    ask: "Lancez-la avec les sous-titres activés. Si quelqu’un parle, chaque mot doit apparaître, corrigé par une personne. Les sous-titres automatiques seuls ne comptent pas.",
  },
  "media-video-captions": {
    what: "Une vidéo sans fichier de sous-titres. Un clip muet n’en a pas besoin, et des sous-titres incrustés dans l’image ne laissent pas de fichier.",
    ask: "Lancez chaque vidéo. Si quelqu’un parle et qu’aucun sous-titre n’apparaît, demandez à la personne qui l’a réalisée d’en ajouter, corrigés par une personne. Les sous-titres automatiques seuls ne comptent pas.",
  },
  "media-video-descriptions": {
    what: "Une vidéo sous-titrée où rien ne décrit ce qu’on voit. Les sous-titres ne donnent que ce qui est dit.",
    ask: "Regardez chaque vidéo les yeux fermés. Si quelque chose vous échappe, comme un graphique ou un texte à l’écran, la bande-son doit le décrire. Une version écrite sur la page ne remplit que le niveau A.",
  },
  "form-error-association": {
    what: "Des messages d’erreur de formulaire qui ne sont pas rattachés à leur champ dans le code. Un lecteur d’écran annonce le champ, mais pas l’erreur posée à côté.",
    ask: "Demandez à votre équipe de développement de relier chaque message à son champ avec aria-describedby.",
  },
  "media-audio-transcript": {
    what: "De l’audio sur la page. Une transcription serait du texte ordinaire, donc la vérification ne peut pas savoir s’il y en a une.",
    ask: "Cherchez à côté de chaque lecteur une version écrite de tout ce qui est dit. S’il n’y en a pas, demandez-la à la personne qui a fait l’enregistrement et mettez-la sur la page.",
  },
  "media-embedded-player": {
    what: "Une vidéo lue dans le lecteur d’une autre entreprise, comme YouTube ou Vimeo. La vidéo se trouve sur leur site, donc la vérification ne peut pas regarder dedans.",
    ask: "Lancez chacune et activez les sous-titres avec le bouton CC. S’il n’y a pas de bouton ou que les sous-titres sont faux, corrigez-les dans le compte qui héberge la vidéo.",
  },
  "pdf-linked-not-checked": {
    what: "Des documents PDF vers lesquels cette page renvoie et que la vérification n’a pas ouverts. Une vérification de page ouvre les deux premiers de votre propre site et compte les autres.",
    ask: "Collez l’adresse d’un document dans la vérification pour le contrôler séparément.",
  },
  "pdf-linked-faults": {
    what: "Un PDF vers lequel cette page renvoie. La vérification l’a ouvert et y a trouvé des défauts, comme l’absence de balises ou de titre. Ils n’entrent pas dans le score de cette page.",
    ask: "Collez l’adresse du document dans la vérification pour obtenir son propre rapport. Demandez ensuite à la personne qui l’a créé de corriger le fichier d’origine et de le remettre en ligne.",
  },
  "office-linked-not-checked": {
    what: "Des fichiers Word, Excel ou PowerPoint vers lesquels cette page renvoie. La vérification les compte et ne les ouvre jamais.",
    ask: "Ouvrez chacun et lancez le vérificateur d’accessibilité intégré à Office, dans l’onglet Révision.",
  },
  "consent-layer-in-frame": {
    what: "Le bandeau cookies se charge depuis le site d’une autre entreprise, dans un cadre : l’analyse ne peut donc pas vérifier ce qu’un lecteur d’écran y entend.",
    ask: "Demandez à un testeur d’ouvrir la page avec un lecteur d’écran, comme VoiceOver sur Mac ou NVDA sous Windows. Le bandeau doit être lu en premier et la touche Tab doit atteindre ses boutons. Refuser doit prendre autant d’étapes qu’accepter.",
  },
  "consent-layer-unheralded": {
    what: "Un bandeau cookies dont le lecteur d’écran n’est jamais averti. Il n’a ni rôle de dialogue ni nom, et la touche Tab ne l’atteint jamais.",
    ask: "Demandez à votre équipe de développement de marquer le bandeau comme dialogue, de lui donner un nom comme « Réglages des cookies » et d’y amener le clavier à son ouverture.",
  },
  "consent-trap-unnamed": {
    what: "La touche Tab reste dans le bandeau cookies, mais le bandeau ne dit jamais ce qu’il est.",
    ask: "Demandez à votre équipe de développement de marquer le bandeau comme dialogue et de lui donner un nom, comme « Réglages des cookies ».",
  },
  "interaction-motion-actuation": {
    what: "La page réagit au téléphone qu’on penche ou qu’on secoue. Une personne qui garde son téléphone sur un support, ou dont les mains tremblent, ne peut pas faire cela.",
    ask: "Demandez à votre équipe de développement si chaque action par inclinaison ou secousse peut aussi se faire en touchant un bouton à l’écran. Demandez ensuite si la réaction au mouvement peut être désactivée.",
  },
  "interaction-gesture-listeners": {
    what: "La page attend des balayages ou des glisser-déposer. Les personnes qui tremblent, ou qui utilisent la voix ou un contacteur, n’y arrivent pas toujours.",
    ask: "Essayez tout ce qui se déplace par balayage, comme un carrousel ou une carte, avec de simples touchers. Tout ce qui demande un balayage ou un glissement demande aussi un bouton, comme des flèches à côté d’un carrousel.",
  },
  "interaction-key-shortcuts": {
    what: "La page guette les appuis de touches sur tout l’écran. Quand une simple lettre est un raccourci, quiconque parle à son ordinateur le déclenche en parlant.",
    ask: "Demandez à votre équipe de développement si un raccourci est une lettre ou un chiffre tout seul. Chacun doit pouvoir être désactivé, modifié, ou n’être actif que pendant que le contrôle a le focus.",
  },
  "interaction-unmarked-language": {
    what: "Des passages écrits dans un autre alphabet que le reste de la page, sans rien qui dise de quelle langue il s’agit. Un lecteur d’écran les lit avec la mauvaise prononciation.",
    ask: "Demandez à votre équipe de développement de marquer chaque passage avec sa langue. L’analyse ne repère qu’un changement d’alphabet, alors posez aussi la question pour les passages en langue étrangère écrits dans l’alphabet de la page.",
  },
  "interaction-title-tooltip": {
    what: "Des infobulles qui n’apparaissent qu’au survol de la souris. Au clavier ou sur écran tactile, on ne les voit jamais, et elles disparaissent quand on s’en approche.",
    ask: "Survolez chacune et lisez-la. Si elle dit quelque chose d’utile, mettez ce texte sur la page. Ou faites que l’infobulle s’ouvre aussi quand le clavier l’atteint, et se ferme avec Échap.",
  },
  "interaction-orientation-lock": {
    what: "Les styles de la page la retournent ou la masquent quand on tourne le téléphone. Elle est probablement bloquée dans une orientation.",
    ask: "Ouvrez la page sur un téléphone et tournez-le dans les deux sens. Tout doit continuer à fonctionner.",
  },
  "interaction-no-status-region": {
    what: "La page a des boutons ou des formulaires, mais rien n’est prévu pour lire les changements à voix haute. Si une liste se filtre ou si « Enregistré » s’affiche sans rechargement, un lecteur d’écran ne dit rien.",
    ask: "Essayez les boutons et formulaires de la page et notez chaque message qui apparaît sans rechargement. Demandez à votre équipe de développement de placer ces messages dans une région live (aria-live). Un lecteur d’écran lit cette partie de la page dès qu’elle change.",
  },
  "interaction-acts-on-change": {
    what: "Des menus ou des cases dont le code laisse penser qu’ils agissent dès qu’on les règle, sans bouton. Nous ne les avons pas essayés, car cela pourrait passer une vraie commande.",
    ask: "Essayez chacun sur une copie de test du site. Si un choix envoie un formulaire ou ouvre une nouvelle page, ajoutez un bouton pour cela. À la place d’un bouton, une note à côté du contrôle peut dire ce que fait le choix.",
  },
  "interaction-pointer-cancellation": {
    what: "Des contrôles qui agissent dès qu’on appuie plutôt qu’au relâchement. Appuyez sur l’un par erreur et il n’y a aucun moyen de glisser à côté avant de lâcher.",
    ask: "Demandez à votre équipe de développement de les faire agir au relâchement.",
  },
  "aria-valid-attr-value": {
    what: "Des étiquettes du code qui désignent une autre partie de la page par son id. La vérification n’a pas pu confirmer que cette partie existe.",
    ask: "Demandez à votre équipe de développement de vérifier que chaque id cité par un attribut aria est sur la page et n’est pas masqué.",
  },
  "aria-allowed-role": {
    what: "Des éléments dotés d’un rôle dans le code, comme bouton ou onglet, qui ne leur convient peut-être pas. Que ce soit faux dépend de leur comportement.",
    ask: "Demandez à votre équipe de développement de vérifier que chacun fonctionne comme son rôle le promet, clavier compris. Sinon, retirez le rôle et utilisez l’élément natif correspondant, comme un vrai bouton.",
  },
  "aria-prohibited-attr": {
    what: "Des éléments dotés d’un nom dans le code que leur type n’autorise peut-être pas. Un lecteur d’écran peut alors ignorer ce nom.",
    ask: "Demandez à votre équipe de développement de vérifier que chacun est lu avec le nom prévu. Sinon, placez le nom sur un élément autorisé à en porter un.",
  },
  "css-orientation-lock": {
    what: "Des styles qui bloquent peut-être la page en portrait ou en paysage. La vérification qui l’a trouvé est encore expérimentale et peut se tromper.",
    ask: "Ouvrez la page sur un téléphone et tournez-le dans les deux sens. Tout doit continuer à fonctionner.",
  },
  "label-content-name-mismatch": {
    what: "Des contrôles dont le nom dans le code ne contient peut-être pas les mots affichés. La vérification n’a pas pu trancher, le plus souvent parce que le contrôle est nommé d’après sa valeur.",
    ask: "Demandez à votre équipe de développement de comparer ce que chacun affiche avec le nom que lit un lecteur d’écran. Le nom lu doit contenir les mots visibles, dans le même ordre.",
  },
  "duplicate-id-aria": {
    what: "Un id peut-être utilisé plus d’une fois. Chaque libellé de code qui le désigne ne suit que le premier, donc un nom peut s’attacher en silence au mauvais élément.",
    ask: "Demandez à votre équipe de développement de rendre chaque id de la page unique, en commençant par ceux auxquels un attribut aria renvoie.",
  },
};

export const PRINCIPLES_FR: Record<
  string,
  { principleLabel: string; plainTitle: string; plainDescription: string }
> = {
  "1": {
    principleLabel: "Perceptible",
    plainTitle: "Peut-on le voir et l’entendre ?",
    plainDescription:
      "Texte trop pâle, images sans description, vidéos sans sous-titres, audio sans transcription.",
  },
  "2": {
    principleLabel: "Utilisable",
    plainTitle: "Peut-on s’en servir ?",
    plainDescription:
      "Savoir si l’on peut traverser votre site au clavier, sur un téléphone, à la voix ou sans motricité fine des mains.",
  },
  "3": {
    principleLabel: "Compréhensible",
    plainTitle: "Peut-on le comprendre ?",
    plainDescription:
      "Savoir si vos mots et votre mise en page ont du sens, et si le site se comporte comme les gens s’y attendent.",
  },
  "4": {
    principleLabel: "Robuste",
    plainTitle: "Est-ce que cela continuera de marcher ?",
    plainDescription:
      "Savoir si votre site marche dans d’autres navigateurs et avec les lecteurs d’écran.",
  },
};

export const LEVEL_FRAMING_FR: Partial<Record<"A" | "AA" | "AAA", string>> = {
  A: "Exigence de base (niveau A)",
  AA: "Exigé par la loi dans la plupart des pays (niveau AA)",
  AAA: "Avancé (niveau AAA) : une bonne idée, ni obligatoire ni comptée",
};
