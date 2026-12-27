import os

from wsgi import app

if __name__ == "__main__":
    host = os.environ.get("HOST", app.config.get("HOST", "0.0.0.0"))
    port = int(os.environ.get("PORT", app.config.get("PORT", 5000)))
    debug = os.environ.get("FLASK_DEBUG", "1" if app.config.get("FLASK_DEBUG") else "0") == "1"
    app.run(host=host, port=port, debug=debug)
