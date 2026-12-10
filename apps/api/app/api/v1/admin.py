from fastapi import APIRouter, Depends

from app.api.deps import require_admin
from app.models import User
from app.schemas.user import UserOut

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/me", response_model=UserOut, summary="Admin-only identity check")
def me(user: User = Depends(require_admin)):
    return user
