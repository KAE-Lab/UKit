#!/usr/bin/env bash
# La sauvegarde de la base, sur le poste : le plan gratuit de Supabase n'en fait aucune.
#
# Les donnees seules, une table par fichier CSV : le schema, les fonctions et les politiques sont dans
# `supabase/migrations/`. `psql` et non `pg_dump`, qui refuse un serveur plus recent que lui.
#
# Le dossier porte des donnees personnelles (retours, jetons de notification) : il vit hors du depot,
# lisible par le seul proprietaire du poste, et ne garde que les sept dernieres sauvegardes, une par
# jour comme le faisait le Pro — ce que la base a efface ne survit pas plus longtemps ici.
#
#   tools/base/sauvegarder.sh              ecrit ~/Sauvegardes/ukit/AAAA-MM-JJ/
#   tools/base/sauvegarder.sh verifier     relit la derniere dans des tables temporaires et compare
#
# Restaurer une table, apres les migrations : docs/backend.md, « Sauvegarder et restaurer ».

set -euo pipefail

RACINE="$(cd "$(dirname "$0")/../.." && pwd)"
DESTINATION="${UKIT_SAUVEGARDES:-$HOME/Sauvegardes/ukit}"
GARDEES=7

set -a
# shellcheck disable=SC1091
. "$RACINE/.env"
set +a
export PGPASSWORD="$SUPABASE_DB_PASSWORD"
REFERENCE="$(echo "$SUPABASE_URL" | sed 's|https://||;s|\..*||')"

base() {
	psql "host=aws-0-eu-west-2.pooler.supabase.com port=5432 dbname=postgres user=postgres.$REFERENCE sslmode=require" \
		-v ON_ERROR_STOP=1 -X -q "$@"
}

# Toutes les tables de l'application, decouvertes et non enumerees : une table ajoutee demain est sauvegardee.
# Sauf les empreintes d'adresse et leur cle, qui doivent disparaitre avec le jour (PRIVACY.md, point 6).
tables() {
	base -At -c "select format('%I.%I', schemaname, tablename) from pg_tables where schemaname in ('public', 'private') and tablename not in ('empreintes_ip', 'sel_des_adresses') order by 1"
}

sauvegarder() {
	umask 077
	mkdir -p "$DESTINATION"
	local jour encours
	jour="$(date +%F)"
	encours="$(mktemp -d "$DESTINATION/.en-cours-XXXXXX")"
	trap 'rm -rf "$encours"' EXIT

	# Un seul instant pour toutes les tables, et une seule connexion.
	{
		echo "begin isolation level repeatable read read only;"
		tables | while read -r table; do
			echo "\\copy (select * from $table) to '$encours/$table.csv' with (format csv, header)"
		done
		echo "commit;"
	} >"$encours/.commandes"
	base -f "$encours/.commandes"
	rm "$encours/.commandes"
	gzip "$encours"/*.csv

	# Les visuels publies : seuls ceux que la sauvegarde precedente n'a pas, ils ne changent jamais de contenu.
	mkdir -p "$DESTINATION/media"
	base -At -c "select name from storage.objects where bucket_id = 'media' order by 1" | while read -r nom; do
		[ -s "$DESTINATION/media/$nom" ] && continue
		mkdir -p "$DESTINATION/media/$(dirname "$nom")"
		curl -fsS -o "$DESTINATION/media/$nom" "$SUPABASE_URL/storage/v1/object/public/media/$nom"
	done

	rm -rf "${DESTINATION:?}/$jour"
	mv "$encours" "$DESTINATION/$jour"
	trap - EXIT
	find "$DESTINATION" -maxdepth 1 -type d -name '20??-??-??' | sort | head -n "-$GARDEES" | xargs -r rm -rf
	echo "$DESTINATION/$jour : $(find "$DESTINATION/$jour" -name '*.csv.gz' | wc -l) tables, $(du -sh "$DESTINATION/$jour" | cut -f1)"
}

# La seule preuve qu'une sauvegarde en est une : la relire dans la forme des tables, sans rien ecrire.
verifier() {
	local derniere
	derniere="$(find "$DESTINATION" -maxdepth 1 -type d -name '20??-??-??' | sort | tail -1)"
	[ -n "$derniere" ] || { echo "aucune sauvegarde dans $DESTINATION" >&2; exit 1; }
	{
		echo "begin;"
		for fichier in "$derniere"/*.csv.gz; do
			local table
			table="$(basename "$fichier" .csv.gz)"
			echo "create temp table relue (like $table) on commit drop;"
			echo "\\copy relue from program 'gzip -dc $fichier' with (format csv, header)"
			echo "select '$table', (select count(*) from relue) as relues, (select count(*) from $table) as en_base;"
			echo "drop table relue;"
		done
		echo "rollback;"
	} | base -At
}

case "${1:-}" in
	"") sauvegarder ;;
	verifier) verifier ;;
	*) echo "usage : $0 [verifier]" >&2; exit 1 ;;
esac
