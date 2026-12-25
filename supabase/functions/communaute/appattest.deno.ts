/**
 * La verification App Attest jouee sous Deno, le moteur de la fonction en production : l'attestation
 * et l'assertion d'un vrai iPhone, puis une signature alteree. `npm test` tourne sous Node, dont le
 * WebCrypto accepte ce que celui de Deno refuse : les signatures des certificats d'Apple y passaient
 * alors que la fonction rendait « Not implemented » a chaque iPhone (2026-12-25).
 *
 *     npm run test:deno     (joue a la suite de `npm test`, donc par la CI)
 */

import { decode, encode } from 'cborg';

import fixture from './fixtures/app-attest-ios-14.3.json' with { type: 'json' };
import { verifierAssertion, verifierAttestation } from './appattest.ts';

const b64 = (texte: string) => Uint8Array.from(atob(texte), (c) => c.charCodeAt(0));

function exiger(condition: boolean, quoi: string): void {
    if (!condition) throw new Error(`sous Deno : ${quoi}`);
}

const demande = {
    attestation: b64(fixture.attestation.objet),
    clientData: b64(fixture.attestation.clientData),
    cle: b64(fixture.attestation.cle),
    applications: [fixture.application],
    maintenant: new Date(fixture.attestation.instant),
};

const { clePublique, environnement } = await verifierAttestation(demande);
exiger(environnement === 'developpement', 'l attestation d un vrai iPhone est refusee');

const falsifiee = decode(demande.attestation) as { attStmt: { x5c: Uint8Array[] } };
const feuille = falsifiee.attStmt.x5c[0];
feuille[feuille.length - 1] ^= 1;
const refus = await verifierAttestation({ ...demande, attestation: encode(falsifiee) }).then(() => null, (erreur: unknown) => erreur);
exiger((refus as { raison?: unknown } | null)?.raison === 'chaine', 'une signature falsifiee n est pas refusee');

const { compteur } = await verifierAssertion({
    assertion: b64(fixture.assertion.objet),
    clientData: b64(fixture.assertion.clientData),
    clePublique,
    applications: [fixture.application],
    compteurConnu: 0,
});
exiger(compteur === fixture.assertion.compteur, 'l assertion d un vrai iPhone est refusee');

console.info('App Attest verifie sous Deno');
