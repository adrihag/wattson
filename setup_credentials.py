"""CLI alternative to the login page: stores the MySkoda password in the Windows Credential Manager."""

import getpass

from enyaq import config


def main() -> None:
    email = input("Email MySkoda : ").strip()
    password = getpass.getpass("Mot de passe MySkoda (masqué) : ")
    if not email or not password:
        raise SystemExit("email et mot de passe requis")
    config.save_account(email, password)
    print("OK : mot de passe stocké dans le Gestionnaire d'identifiants Windows, email dans .env.")


if __name__ == "__main__":
    main()
