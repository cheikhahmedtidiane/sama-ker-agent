"""Crée un compte de conseiller (le premier doit être administrateur).

    python -m webapp.backend.creer_compte --admin
    python -m webapp.backend.creer_compte --email aminata.fall@agence.sn --nom "Aminata Fall"

Le mot de passe est demandé au clavier (il ne s'affiche pas et n'apparaît jamais dans
l'historique du terminal). Il est stocké haché (bcrypt), jamais en clair.
"""

import argparse
import getpass
import sys

from webapp.backend import db, securite
from webapp.backend.config import chemin_base


def main():
    p = argparse.ArgumentParser(description="Crée un compte de conseiller pour l'application web.")
    p.add_argument("--email", help="adresse email (identifiant de connexion)")
    p.add_argument("--nom", help="nom affiché, ex. « Aminata Fall »")
    p.add_argument("--admin", action="store_true", help="compte administrateur")
    args = p.parse_args()

    db.initialiser()
    email = (args.email or input("Adresse email : ")).strip().lower()
    nom = (args.nom or input("Nom affiché : ")).strip()
    if "@" not in email or not nom:
        sys.exit("Adresse email et nom obligatoires.")
    if db.conseiller_par_email(email):
        sys.exit(f"Un compte existe déjà pour {email}.")
    role = "admin" if args.admin or db.nombre_conseillers() == 0 else "conseiller"

    while True:
        mdp = getpass.getpass("Mot de passe (il ne s'affiche pas) : ")
        if raison := securite.probleme_mdp(mdp):
            print(f"Mot de passe refusé : {raison}.")
            continue
        if getpass.getpass("Confirmez le mot de passe : ") != mdp:
            print("Les deux saisies diffèrent, recommencez.")
            continue
        break

    compte = db.creer_conseiller(email, nom, securite.hacher(mdp), role)
    print(f"Compte créé : {compte['nom']} <{compte['email']}> · rôle {compte['role']}")
    print(f"Base : {chemin_base()}")


if __name__ == "__main__":
    main()
