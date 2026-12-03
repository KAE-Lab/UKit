import type { NatureDeLigne } from '../services/PlanningAssembly';

export interface CourseData {
	/** L'identifiant de la source ; la fiche y retrouve la seance dans l'annee lue (seancesRestantes.ts). */
	id?: string;
	subject: string;
	date: { start: string; end: string };
	schedule: string;
	description: string;
	color?: string;
	category: string;
	/** Le premier code d'UE, celui que la fiche affiche ; `ues` porte tous les codes du cours. */
	UE?: string;
	ues?: string[];
	starttime: string;
	endtime: string;
	/**
	 * Les batiments declares par la source (`Batiment A28`), quand elle en declare.
	 *
	 * La fiche de cours les lit avant de deviner une salle dans la description. Facultatif : l'export
	 * iCalendar n'en a pas, et les caches ecrits avant ce champ non plus (PlanningAssembly.ts).
	 */
	sites?: string[];
	/** Les intitules de matiere declares par la source, tous, quand elle en declare (PlanningAssembly.ts). */
	modules?: string[];
	/** `telephone` pour un evenement d'un calendrier de l'appareil ; absent pour un cours (PlanningAssembly.ts). */
	source?: 'telephone';
	journeeEntiere?: boolean;
	/** Ce que le cours etait avant un changement detecte (PlanningAssembly.ts, lot 6). */
	avant?: string;
	idTelephone?: string;
	/** L'annonce d'un evenement du campus, qui s'affiche comme un calendrier du telephone (lot 5, PlanningAssembly.ts). */
	annonce?: string;
	/** L'epreuve d'Apogee d'ou vient l'evenement, qui s'affiche comme un calendrier du telephone (lot 8, PlanningAssembly.ts). */
	epreuve?: string;
	point?: { lat: number; lng: number };
	/** Le lieu d'un rendez-vous du telephone, tel quel ; jamais pose par une source de cours (PlanningAssembly.ts). */
	lieu?: string;
	/** Ce qu'est chaque ligne de la description, quand la source le dit (PlanningAssembly.ts). */
	natures?: Readonly<Record<string, NatureDeLigne>>;
}

export * from './CourseRow';
export * from './CourseGroupCarousel';
export * from './CalendarNewEventPrompt';