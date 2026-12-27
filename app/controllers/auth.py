import re

from flask import Blueprint, current_app, redirect, render_template, request, session, url_for
from sqlalchemy.exc import IntegrityError

from ..csrf import validate_csrf
from ..extensions import db
from ..lib.loader import DEFAULT_THEME
from ..models import User

auth_bp = Blueprint("auth", __name__, url_prefix="/auth")

USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")


def _safe_next(target: str | None) -> str:
    if target and target.startswith("/") and not target.startswith("//"):
        return target
    return url_for("main.index")


def _ctx(**extra):
    cfg = current_app.engine_config.load()
    ctx = {
        "engine_settings": cfg,
        "active_theme": cfg.get("ui_theme") or current_app.config.get("UI_THEME") or DEFAULT_THEME,
        "active_theme_mode": current_app.config.get("UI_THEME_MODE", "light"),
    }
    ctx.update(extra)
    return ctx


@auth_bp.route("/login", methods=["GET", "POST"])
def login():
    next_url = request.args.get("next") or request.form.get("next") or ""
    if request.method == "GET" and session.get("user"):
        return redirect(_safe_next(next_url))

    error = None
    username = ""
    status = 200
    if request.method == "POST":
        username = (request.form.get("username") or "").strip()
        password = request.form.get("password") or ""
        if not validate_csrf():
            error = "Сессия устарела. Обновите страницу и попробуйте снова."
            status = 400
        elif not username or not password:
            error = "Введите логин и пароль."
            status = 400
        else:
            user = User.query.filter(db.func.lower(User.username) == username.lower()).first()
            if user and user.check_password(password):
                session.clear()
                session["user"] = user.username
                session["user_id"] = user.id
                session.permanent = True
                return redirect(_safe_next(next_url))
            error = "Неверный логин или пароль."
            status = 400
    return render_template("auth/login.html", **_ctx(error=error, username=username, next_url=next_url)), status


@auth_bp.route("/register", methods=["GET", "POST"])
def register():
    next_url = request.args.get("next") or request.form.get("next") or ""
    if request.method == "GET" and session.get("user"):
        return redirect(_safe_next(next_url))

    errors = []
    username = ""
    status = 200
    if request.method == "POST":
        username = (request.form.get("username") or "").strip()
        password = request.form.get("password") or ""
        password2 = request.form.get("password2") or ""
        if not validate_csrf():
            errors.append("Сессия устарела. Обновите страницу и попробуйте снова.")
        if not USERNAME_RE.match(username):
            errors.append("Логин: 3–32 символа, буквы, цифры, точка, дефис или подчёркивание.")
        if len(password) < 6:
            errors.append("Пароль должен быть не короче 6 символов.")
        if password != password2:
            errors.append("Пароли не совпадают.")
        if not errors and User.query.filter(db.func.lower(User.username) == username.lower()).first():
            errors.append("Такой логин уже занят.")
        if not errors:
            user = User(username=username)
            user.set_password(password)
            db.session.add(user)
            try:
                db.session.commit()
            except IntegrityError:
                db.session.rollback()
                errors.append("Такой логин уже занят.")
            else:
                session.clear()
                session["user"] = user.username
                session["user_id"] = user.id
                session.permanent = True
                return redirect(_safe_next(next_url))
        if errors:
            status = 400
    return render_template("auth/register.html", **_ctx(errors=errors, username=username, next_url=next_url)), status


@auth_bp.post("/logout")
def logout():
    if not validate_csrf():
        return ("Bad Request", 400)
    session.clear()
    return redirect(url_for("auth.login"))
