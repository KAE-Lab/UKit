import React from 'react';
import { DeviceEventEmitter } from 'react-native';
import moment from 'moment';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { View } from 'react-native';

import CalendarDay from '../components/CalendarDay';
import CalendarWeek from '../components/CalendarWeek';
import { DayComponent, WeekComponent } from '../components/ScheduleList';
import style, { tokens } from '../../../shared/theme/Theme';
import Translator from '../../../shared/i18n/Translator';
import { AppContext, SettingsManager } from '../../../shared/services/AppCore';
import { onRetourAuPremierPlan } from '../../../shared/services/premierPlan';
import { compter } from '../../../shared/mesure';
import { DayViewHeader } from '../components/DayViewHeader';
import { FonduDeBord } from '../../../shared/ui/FonduDeBord';
import { calendrierOuEcrire, ouvrirEditeurDeCreation } from '../services/TelephoneSource';
import { abonnerAuxEvenements, rafraichirLesEvenements } from '../../../shared/evenements';
import { abonnerAuxEpreuves } from '../../../shared/examens';
import { lundiDeSemaineIso, semaineIsoDe, type SemaineIso } from '../services/PlanningAssembly';

function capitalize(str: string) {
	return `${str.charAt(0).toUpperCase()}${str.substr(1)}`;
}

// Par le numero et l'annee ISO, et non par l'ordre des cles d'un objet : la comparaison d'avant
// passait par `Object.entries(...).toString()`, qui dependait de l'ordre dans lequel chaque appelant
// construisait son objet.
const findIndexOfObject = (objectList: readonly SemaineIso[], object: SemaineIso) =>
	objectList.findIndex((semaine) => semaine.week === object.week && semaine.year === object.year);

export interface DayViewProps {
    navigation?: import('@react-navigation/native').NavigationProp<Record<string, unknown>>;
    groupName: string | string[];
}

export interface DayViewState {
    currentDay: moment.Moment;
    currentDayIndex: number;
    selectedDayIndex: number;
    shownMonth: { number: number; string: string };
    days: moment.Moment[];
    selectedDay: moment.Moment;
    currentWeek: { week: number; year: number };
    currentWeekIndex: number;
    selectedWeekIndex: number;
    weeks: { week: number; year: number }[];
    selectedWeek: { week: number; year: number };
    mode: 'day' | 'week';
    /** Incrementee quand le telephone est a relire sans reseau ; `ScheduleList` la regarde (6.1.x-D). */
    revisionTelephone: number;
    /** Le calendrier ou l'editeur du systeme ecrira ; `null` = pas de « + ». */
    calendrierPourAjout: string | null;
}

class DayView extends React.Component<DayViewProps, DayViewState> {
	static contextType = AppContext;
	/**
	 * Le contexte applicatif, type.
	 *
	 * `React.Component` declare `context: unknown` et `contextType` en fournit la **valeur**, pas le
	 * type. Redeclarer le champ ici l'**ecraserait** (TS2612), et le `declare` que TypeScript
	 * recommande est refuse par la couche Flow du preset Babel de React Native : l'application ne
	 * bundlerait plus. Un accesseur donne le meme confort sans toucher a la chaine de build.
	 */
	private get app(): React.ContextType<typeof AppContext> {
	    return this.context as React.ContextType<typeof AppContext>;
	}
	static lastSelectedDay: moment.Moment | null = null;
	static lastSelectedWeek: { week: number; year: number } | null = null;
    viewability: { itemVisiblePercentThreshold: number };
    scrollTimeout: NodeJS.Timeout | null = null;
    mockListener: import('react-native').EmitterSubscription | null = null;
    desabonnerRetour: (() => void) | null = null;
    desabonnerFocus: (() => void) | null = null;
    desabonnerEvenements: (() => void) | null = null;
    desabonnerEpreuves: (() => void) | null = null;
    demonte = false;
    calendarList: import('react-native').FlatList<unknown> | null = null;

	constructor(props: DayViewProps) {
		super(props);

		const currentDay = moment();
		const days = DayView.generateDays();

		const currentWeek = semaineIsoDe(currentDay);
		const weeks = DayView.generateWeeks();

		const selectedDay = DayView.lastSelectedDay || currentDay;
		const selectedWeek = DayView.lastSelectedWeek || currentWeek;

		const selectedDayIndex = days.findIndex((e: moment.Moment) => e.isSame(selectedDay, 'day'));
		const selectedWeekIndex = findIndexOfObject(weeks, selectedWeek);

		this.state = {
			currentDay,
			currentDayIndex: days.findIndex((e) => e.isSame(currentDay, 'day')),
			selectedDayIndex: selectedDayIndex >= 0 ? selectedDayIndex : 0,
			shownMonth: {
				number: selectedDay.month(),
				string: capitalize(selectedDay.format('MMMM')),
			},
			days,
			selectedDay,
			currentWeek,
			currentWeekIndex: findIndexOfObject(weeks, currentWeek),
			selectedWeekIndex: selectedWeekIndex >= 0 ? selectedWeekIndex : 0,
			weeks,
			selectedWeek,
			mode: 'day',
			revisionTelephone: 0,
			calendrierPourAjout: null,
		};

		this.viewability = { itemVisiblePercentThreshold: 50 };
		this.scrollTimeout = null;
	}

	componentDidMount() {
		// La vue affichee compte (7-D) : le jour au montage, puis chaque bascule.
		compter('planning.jour');
		this.scrollToSelection(false);
		this.mockListener = DeviceEventEmitter.addListener('timeMockChanged', () => {
			this.reinitializeDates();
		});
		// Le jour courant est calcule au montage, et l'onglet ne se demonte jamais : laisse en
		// arriere-plan jusqu'au lendemain, « Aujourd'hui » menait encore a la veille (mesure en
		// production le 2 septembre 2026). Au retour, si la date a change, tout se recalcule comme au
		// lancement — le meme geste que la simulation temporelle juste au-dessus (6.1-C).
		this.desabonnerRetour = onRetourAuPremierPlan(() => {
			if (!moment().isSame(this.state.currentDay, 'day')) this.reinitializeDates();
			// L'agenda a pu changer pendant l'absence : le systeme n'expose aucun evenement pour le
			// dire, relire au retour suffit (6.1.x-D).
			this.relireTelephone();
			void rafraichirLesEvenements();
		});
		// Le mode semaine n'a pas de relecture au focus, la journee en a une qui repasse par le reseau :
		// celle-ci ne lit que le telephone, et cede a un chargement en cours.
		this.desabonnerFocus = this.props.navigation?.addListener('focus', this.surFocus) ?? null;
		// Les evenements du campus (lot 5) : un ajout, un masque, l'abonnement ou une lecture des annonces
		// se remelent comme un calendrier du telephone ; la lecture, au plus toutes les demi-heures.
		this.desabonnerEvenements = abonnerAuxEvenements(this.relireTelephone);
		void rafraichirLesEvenements();
		// Les epreuves d'Apogee (lot 8) : une lecture du widget Examens, le reglage, une deconnexion.
		this.desabonnerEpreuves = abonnerAuxEpreuves(this.relireTelephone);
		SettingsManager.on('calendriersAffiches', this.surCalendriersAffiches);
		SettingsManager.on('language', this.relocaliser);
		void this.relireCalendrierPourAjout();
	}

	/**
	 * Une instance `moment` garde la locale de sa creation : les jours du ruban, crees au montage,
	 * restaient en francais apres un passage a l'anglais — « Novembre », « SAM. » — jusqu'au
	 * lancement suivant (constate au banc, audit du lot 1, 2026-11-10). La selection ne bouge pas.
	 */
	relocaliser = (langue: string) => {
		const selectedDay = moment(this.state.selectedDay).locale(langue);
		this.setState({
			days: this.state.days.map((jour) => moment(jour).locale(langue)),
			currentDay: moment(this.state.currentDay).locale(langue),
			selectedDay,
			shownMonth: { number: selectedDay.month(), string: capitalize(selectedDay.format('MMMM')) },
		});
	};

	relireTelephone = () => this.setState((etat) => ({ revisionTelephone: etat.revisionTelephone + 1 }));

	surFocus = () => {
		this.relireTelephone();
		void rafraichirLesEvenements();
	};

	surCalendriersAffiches = () => {
		void this.relireCalendrierPourAjout();
		this.relireTelephone();
	};

	relireCalendrierPourAjout = async () => {
		const calendrierPourAjout = await calendrierOuEcrire();
		if (!this.demonte) this.setState({ calendrierPourAjout });
	};

	/** Le jour que le « + » propose : celui qui est affiche, ou aujourd'hui dans la semaine courante. */
	jourAffiche(): moment.Moment {
		if (this.state.mode === 'day') return this.state.selectedDay.clone();
		const { week, year } = this.state.selectedWeek;
		const courante = this.state.currentWeek;
		// `moment()`, jamais `new Date()` : le simulateur de date ne deplace que `moment.now`.
		return week === courante.week && year === courante.year ? moment() : lundiDeSemaineIso({ week, year });
	}

	/**
	 * Le « + » : l'editeur du systeme, pre-rempli sur le jour affiche a 9 h et sur un calendrier
	 * affiche — pour que l'evenement soit dans le Planning au retour. Pas d'editeur maison (6.1.x-D).
	 * `startNewActivityTask: false` : sans lui, Android resout « done » a l'ouverture, avant la saisie.
	 */
	ajouterEvenement = async () => {
		try {
			// Une seule relecture : quand un calendrier vient d'etre adopte, c'est l'evenement du
			// reglage qui la declenche, et la redemander ici rendait la liste deux fois de suite —
			// d'ou le battement visible sur appareil le 2026-09-08.
			if (await ouvrirEditeurDeCreation(this.jourAffiche())) return;
		} catch (erreur) {
			console.warn(`[telephone] editeur du systeme : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
		}
		this.relireTelephone();
	};

	reinitializeDates = () => {
		const currentDay = moment();
		const days = DayView.generateDays();
		const currentWeek = semaineIsoDe(currentDay);
		const weeks = DayView.generateWeeks();

		const selectedDayIndex = days.findIndex((e) => e.isSame(currentDay, 'day'));
		const selectedWeekIndex = findIndexOfObject(weeks, currentWeek);

		DayView.lastSelectedDay = currentDay;
		DayView.lastSelectedWeek = currentWeek;

		this.setState({
			currentDay,
			currentDayIndex: selectedDayIndex,
			selectedDayIndex: Math.max(0, selectedDayIndex),
			shownMonth: {
				number: currentDay.month(),
				string: capitalize(currentDay.format('MMMM')),
			},
			days,
			selectedDay: currentDay,
			currentWeek,
			currentWeekIndex: selectedWeekIndex,
			selectedWeekIndex: Math.max(0, selectedWeekIndex),
			weeks,
			selectedWeek: currentWeek,
		}, () => {
			this.scrollToSelection(true);
		});
	};

	scrollToSelection = (animated = true) => {
		this.scrollTimeout = setTimeout(() => {
			const index = this.state.mode === 'day' ? this.state.selectedDayIndex : this.state.selectedWeekIndex;
			if (index >= 0) {
				this.calendarList?.scrollToIndex({
					index,
					animated,
					viewPosition: 0.5,
				});
			}
		}, 50);
	};

	/**
	 * Le ruban se recentre sur le jour choisi a sa premiere mesure (7-J) : la minuterie du montage
	 * pouvait partir avant que la liste ait une largeur, et le jour restait colle au bord gauche, la
	 * ou `initialScrollIndex` le pose.
	 */
	recentrerRuban = () => this.scrollToSelection(false);

	componentWillUnmount() {
		this.demonte = true;
		if (this.scrollTimeout) clearTimeout(this.scrollTimeout);
		if (this.mockListener) this.mockListener.remove();
		if (this.desabonnerRetour) this.desabonnerRetour();
		if (this.desabonnerFocus) this.desabonnerFocus();
		if (this.desabonnerEvenements) this.desabonnerEvenements();
		if (this.desabonnerEpreuves) this.desabonnerEpreuves();
		SettingsManager.unsubscribe('calendriersAffiches', this.surCalendriersAffiches);
		SettingsManager.unsubscribe('language', this.relocaliser);
	}

	static getCalendarListItemLayout = (data: unknown[] | null | undefined, index: number) => ({
		length: style.calendarList.itemSize,
		offset: style.calendarList.itemSize * index + tokens.space.md,
		index,
	});

	static generateDays() {
		const currentDate = moment();
		const start = moment().date(1).month(7);
		if (currentDate.month() > 6) start.year(currentDate.year());
		else start.year(currentDate.year() - 1);
		const days = [];
		for (let i = 0; i < 365; i++) days.push(moment(start).add(i, 'd'));
		return days;
	}

	static generateWeeks = () => {
		const currentDate = moment();
		const start = moment().date(1).month(7);
		if (currentDate.month() > 6) start.year(currentDate.year());
		else start.year(currentDate.year() - 1);
		const weeks = [];
		let firstWeek = null;
		for (let i = 0; i < 365; i += 7) {
			const date = moment(start).add(i, 'd');
			// L'annee ISO, pas l'annee civile : la semaine du 28 decembre 2026 est la 53e de 2026, meme
			// le samedi 2 janvier qui la represente ici (PlanningAssembly.semaineIsoDe).
			const { week, year } = semaineIsoDe(date);
			if (week !== firstWeek) {
				if (firstWeek === null) firstWeek = week;
				weeks.push({ week, year });
			} else break;
		}
		return weeks;
	};

	renderCalendarDayItem = ({ item }: { item: moment.Moment }) => (
		<CalendarDay
			item={item}
			selectedDay={this.state.selectedDay}
			currentDay={this.state.currentDay}
			onPressItem={this.onDayItemPress}
			theme={style.Theme[this.app.themeName]}
		/>
	);

	extractCalendarDayKey = (item: moment.Moment) =>
		`${item.date()}-${item.month()}-${this.app.themeName}`;

	onDayItemPress = (dayItem: moment.Moment) => {
		const index = this.state.days.findIndex((d) => d.isSame(dayItem, 'day'));
		DayView.lastSelectedDay = dayItem;
		this.setState({ selectedDay: dayItem, selectedDayIndex: index }, () => {
			if (index >= 0) {
				this.scrollTimeout = setTimeout(() => {
					this.calendarList?.scrollToIndex({
						index,
						animated: true,
						viewPosition: 0.5,
					});
				}, 50);
			}
		});
	};

	checkViewableItems = (info: { viewableItems: import('react-native').ViewToken[] }) => {
		if (!info.viewableItems.length) return;
		const date = moment(info.viewableItems[0].item);
		if (date.month() !== this.state.shownMonth.number) {
			this.setState({
				shownMonth: {
					number: date.month(),
					string: capitalize(date.format('MMMM')),
				},
			});
		}
	};

	renderCalendarWeekItem = ({ item }: { item: { week: number; year: number } }) => (
		<CalendarWeek
			week={item}
			selectedWeek={this.state.selectedWeek}
			currentWeek={this.state.currentWeek}
			onPressItem={this.onWeekItemPress}
			theme={style.Theme[this.app.themeName]}
		/>
	);

	extractCalendarWeekKey = (item: { week: number; year: number }) =>
		`S${item.week}-${this.app.themeName}`;

	onWeekItemPress = (item: { week: number; year: number }) => {
		const index = findIndexOfObject(this.state.weeks, item);
		DayView.lastSelectedWeek = item;
		this.setState({ selectedWeek: item, selectedWeekIndex: index }, () => {
			if (index >= 0) {
				this.scrollTimeout = setTimeout(() => {
					this.calendarList?.scrollToIndex({
						index,
						animated: true,
						viewPosition: 0.5,
					});
				}, 50);
			}
		});
	};

	onTodayPress = () => {
		// Minuit passe l'ecran allume, sans aller-retour en arriere-plan : le jour courant n'avait pas
		// ete recalcule, et « Aujourd'hui » menait a la veille (constate au banc, audit du lot 1,
		// 2026-11-10). Le geste recalcule tout, comme le retour au premier plan.
		if (!moment().isSame(this.state.currentDay, 'day')) {
			this.reinitializeDates();
			return;
		}
		if (this.state.mode === 'day') {
			const index = this.state.currentDayIndex;
			DayView.lastSelectedDay = this.state.currentDay;
			this.setState({ selectedDay: this.state.currentDay, selectedDayIndex: index }, () => {
				this.scrollToSelection(true);
			});
		} else {
			const index = this.state.currentWeekIndex;
			DayView.lastSelectedWeek = this.state.currentWeek;
			this.setState({ selectedWeek: this.state.currentWeek, selectedWeekIndex: index }, () => {
				this.scrollToSelection(true);
			});
		}
	};

	onSwitchToWeek = () => { compter('planning.semaine'); this.setState({ mode: 'week' }, () => this.scrollToSelection(false)); };
	onSwitchToDay = () => { compter('planning.jour'); this.setState({ mode: 'day' }, () => this.scrollToSelection(false)); };

	onDayScrollToIndexFailed = (info: { index: number; highestMeasuredFrameIndex: number; averageItemLength: number }) => {
		this.scrollTimeout = setTimeout(() => {
			this.calendarList?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 });
		}, 500);
	};

	render() {
		const theme = style.Theme[this.app.themeName];
		const { mode } = this.state;

		const centerLabel = mode === 'day'
			? this.state.shownMonth.string
			: `${Translator.get('WEEK')} ${this.state.selectedWeek.week}`;

		const leftLabel = mode === 'day'
			? Translator.get('TODAY')
			: Translator.get('THIS_WEEK');

		const rightLabel = mode === 'day' ? Translator.get('WEEK') : Translator.get('DAY');
		const rightIcon = mode === 'day' ? 'calendar-range' : 'calendar';
		const onRightPress = mode === 'day' ? this.onSwitchToWeek : this.onSwitchToDay;

		return (
			<SafeAreaInsetsContext.Consumer>
				{(insets) => (
					<View style={{ flex: 1, backgroundColor: theme.courseBackground }}>
						<DayViewHeader 
                            insets={insets} 
                            theme={theme} 
                            mode={mode} 
                            groupName={this.props.groupName}
                            centerLabel={centerLabel}
                            leftLabel={leftLabel}
                            rightLabel={rightLabel}
                            rightIcon={rightIcon}
                            onTodayPress={this.onTodayPress}
                            onRightPress={onRightPress}
                            onAjouterEvenement={this.state.calendrierPourAjout !== null ? this.ajouterEvenement : undefined}
                            days={this.state.days}
                            extractCalendarDayKey={this.extractCalendarDayKey}
                            viewability={this.viewability}
                            checkViewableItems={this.checkViewableItems}
                            selectedDayIndex={this.state.selectedDayIndex}
                            getCalendarListItemLayout={DayView.getCalendarListItemLayout}
                            renderCalendarDayItem={this.renderCalendarDayItem}
                            onDayScrollToIndexFailed={this.onDayScrollToIndexFailed}
                            setDayListRef={(list) => { this.calendarList = list; }}
                            weeks={this.state.weeks}
                            extractCalendarWeekKey={this.extractCalendarWeekKey}
                            selectedWeekIndex={this.state.selectedWeekIndex}
                            renderCalendarWeekItem={this.renderCalendarWeekItem}
                            onWeekScrollToIndexFailed={this.onDayScrollToIndexFailed}
                            setWeekListRef={(list) => { this.calendarList = list; }}
                            onRubanMesure={this.recentrerRuban}
                            extraData={this.state}
                        />

						{/* Contenu principal. La liste se fond sous l'en-tete : le fondu couvre le
						    rembourrage haut de la liste au repos, et le contenu qui y remonte. */}
						<View style={{ flex: 1 }}>
							{mode === 'day' ? (
								<DayComponent
									key={`day-${this.state.days[0].dayOfYear()}-${this.app.themeName}`}
									day={this.state.selectedDay}
									groupName={this.props.groupName}
									theme={theme}
									navigation={this.props.navigation}
									filtersList={this.app.filters}
									revisionTelephone={this.state.revisionTelephone}
								/>
							) : (
								<WeekComponent
									key={`week-${this.state.selectedWeek.week}-${this.app.themeName}`}
									week={this.state.selectedWeek}
									groupName={this.props.groupName}
									theme={theme}
									navigation={this.props.navigation}
									filtersList={this.app.filters}
									revisionTelephone={this.state.revisionTelephone}
								/>
							)}
							<FonduDeBord fond={theme.courseBackground} />
						</View>
					</View>
				)}
			</SafeAreaInsetsContext.Consumer>
		);
	}
}

export default DayView;
