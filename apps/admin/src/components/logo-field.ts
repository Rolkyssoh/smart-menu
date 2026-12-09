/**
 * Règle d'affichage du champ URL du logo, isolée du composant React (aucun JSX) pour
 * rester testable en process, comme les règles du domaine.
 */
export interface LogoFieldState {
  /** Texte affiché dans le champ : nom du fichier choisi, ou URL saisie. */
  displayedValue: string;
  readOnly: boolean;
  loadedFromFile: boolean;
}

/**
 * Une image choisie sur le disque devient une data URL : le champ montre le nom du
 * fichier (ou un libellé générique quand le nom est inconnu, ex. après rechargement)
 * et devient en lecture seule pour ne pas corrompre la valeur.
 */
export function logoFieldState(
  value: string,
  fileName: string,
  unknownFileNameLabel: string
): LogoFieldState {
  const loadedFromFile = value.startsWith('data:');
  return {
    loadedFromFile,
    readOnly: loadedFromFile,
    displayedValue: loadedFromFile ? fileName || unknownFileNameLabel : value,
  };
}
