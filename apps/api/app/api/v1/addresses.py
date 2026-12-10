import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import Address, User
from app.schemas.shop import AddressIn, AddressOut

router = APIRouter(prefix="/addresses", tags=["addresses"])


def _own(db: Session, user: User, address_id: uuid.UUID) -> Address:
    a = db.get(Address, address_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, "Address not found")
    return a


def _unset_default(db: Session, user: User) -> None:
    db.execute(update(Address).where(Address.user_id == user.id).values(is_default=False))


@router.get("", response_model=List[AddressOut], summary="My saved addresses (default first)")
def list_addresses(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(Address).where(Address.user_id == user.id).order_by(Address.is_default.desc(), Address.created_at, Address.id)).all()


@router.post("", response_model=AddressOut, status_code=201, summary="Add an address (the first one becomes the default)")
def create_address(body: AddressIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    first = not db.scalar(select(Address.id).where(Address.user_id == user.id).limit(1))
    data = body.model_dump()
    data["country"] = data["country"].upper()
    if body.is_default or first:
        _unset_default(db, user)
        data["is_default"] = True
    a = Address(user_id=user.id, **data)
    db.add(a)
    db.commit()
    return a


@router.put("/{address_id}", response_model=AddressOut, summary="Update an address")
def update_address(address_id: uuid.UUID, body: AddressIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = _own(db, user, address_id)
    data = body.model_dump()
    data["country"] = data["country"].upper()
    if body.is_default:
        _unset_default(db, user)
    for k, v in data.items():
        setattr(a, k, v)
    db.commit()
    return a


@router.delete("/{address_id}", status_code=204, summary="Delete an address (past orders keep their own copy)")
def delete_address(address_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = _own(db, user, address_id)
    was_default = a.is_default
    db.delete(a)
    db.flush()
    if was_default:
        nxt = db.scalar(select(Address).where(Address.user_id == user.id).order_by(Address.created_at, Address.id).limit(1))
        if nxt:
            nxt.is_default = True
    db.commit()
    return Response(status_code=204)
