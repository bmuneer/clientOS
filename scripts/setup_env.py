"""Create local Docker settings without printing or overwriting secrets."""
from pathlib import Path
import os
import secrets

root = Path(__file__).resolve().parent.parent
target = root / ".env"
if target.exists():
    print(".env already exists; left unchanged.")
else:
    contents = (root / ".env.example").read_text().replace("POSTGRES_PASSWORD=CHANGE_ME", "POSTGRES_PASSWORD=" + secrets.token_hex(32))
    descriptor = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "w") as stream:
        stream.write(contents)
    print("Created .env with a random database password. Demo mode is enabled for local use.")
