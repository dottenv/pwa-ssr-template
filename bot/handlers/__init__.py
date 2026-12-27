from aiogram import Router

from . import common


def build_router() -> Router:
    router = Router(name="root")
    router.include_router(common.router)
    return router
