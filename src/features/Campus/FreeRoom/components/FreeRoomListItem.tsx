import React, { useContext } from 'react';
import Translator from '../../../../shared/i18n/Translator';
import style, { tokens } from '../../../../shared/theme/Theme';
import { AppContext } from '../../../../shared/services/AppCore';
import { MetaRow } from '../../../../shared/ui/MetaRow';
import { resumeDuBatiment } from '../resumeDuBatiment';
import { BuildingInfo } from '../../services/FreeRoomService';
import { CampusCard } from '../../components/CampusCard';
import { DistanceBadge } from '../../components/CampusCardParts';

interface FreeRoomListItemProps {
    item: BuildingInfo;
    isFavorite: boolean;
    onToggleFavorite: () => void;
    onPress: () => void;
}

export function FreeRoomListItem({ item, isFavorite, onToggleFavorite, onPress }: FreeRoomListItemProps) {
    const { themeName } = useContext(AppContext);
    const theme = style.Theme[themeName];
    return (
        <CampusCard
            title={item.name}
            imageUrl={item.imageUrl}
            isFavorite={isFavorite}
            onToggleFavorite={onToggleFavorite}
            onPress={onPress}
        >
            <MetaRow
                theme={theme}
                icon={{ family: 'material', name: 'location-on' }}
                label={item.campus ?? Translator.get('CAMPUS')}
                numberOfLines={1}
                marginBottom={tokens.space.xs}
                trailing={item.distance !== undefined ? (
                    <DistanceBadge distance={item.distance} theme={theme} icon={{ name: 'walk' }} />
                ) : undefined}
            />

            <MetaRow
                theme={theme}
                icon={{ name: 'clock-outline' }}
                label={resumeDuBatiment(item)}
            />
        </CampusCard>
    );
}
