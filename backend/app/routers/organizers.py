from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import get_current_user, require_admin
from app.database import get_db
from app.models.organizer_application import OrganizerApplication
from app.models.user import User
from app.schemas.organizer import (
    AdminOrganizerApplicationResponse,
    ApplicationStatus,
    OrganizerApplicationCreate,
    OrganizerApplicationResponse,
    OrganizerRevokeResponse,
    OrganizerSummaryResponse,
)

router = APIRouter(prefix="/api", tags=["organizers"])


def _to_admin_application_response(
    application: OrganizerApplication,
    applicant: User,
) -> AdminOrganizerApplicationResponse:
    return AdminOrganizerApplicationResponse(
        id=application.id,
        user_id=application.user_id,
        organization_name=application.organization_name,
        event_type=application.event_type,
        experience_description=application.experience_description,
        status=application.status,
        submitted_at=application.submitted_at,
        reviewed_at=application.reviewed_at,
        reviewed_by=application.reviewed_by,
        applicant_name=applicant.name,
        applicant_email=applicant.email,
    )


def _get_locked_pending_application(
    db: Session,
    application_id: int,
) -> OrganizerApplication:
    application = db.scalar(
        select(OrganizerApplication)
        .where(OrganizerApplication.id == application_id)
        .with_for_update()
    )
    if application is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organizer application not found",
        )
    if application.status != "PENDING":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Organizer application has already been reviewed",
        )
    return application


@router.post(
    "/organizer-applications",
    response_model=OrganizerApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_organizer_application(
    payload: OrganizerApplicationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> OrganizerApplication:
    # Lock the applicant User row and populate existing attributes from DB
    # so the role check never relies on a stale identity-map object from get_current_user.
    locked_user = db.scalar(
        select(User)
        .where(User.id == current_user.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if locked_user is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
        )
    if locked_user.role != "USER":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only regular users can apply to become an organizer",
        )

    existing_pending_id = db.scalar(
        select(OrganizerApplication.id).where(
            OrganizerApplication.user_id == locked_user.id,
            OrganizerApplication.status == "PENDING",
        )
    )
    if existing_pending_id is not None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have a pending organizer application",
        )

    application = OrganizerApplication(
        user_id=locked_user.id,
        organization_name=payload.organization_name,
        event_type=payload.event_type,
        experience_description=payload.experience_description,
        status="PENDING",
    )
    db.add(application)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(application)
    return application


@router.get(
    "/organizer-applications/my",
    response_model=list[OrganizerApplicationResponse],
)
def list_my_organizer_applications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[OrganizerApplication]:
    stmt = (
        select(OrganizerApplication)
        .where(OrganizerApplication.user_id == current_user.id)
        .order_by(
            OrganizerApplication.submitted_at.desc(),
            OrganizerApplication.id.desc(),
        )
    )
    return list(db.scalars(stmt).all())


@router.get(
    "/admin/organizer-applications",
    response_model=list[AdminOrganizerApplicationResponse],
)
def list_admin_organizer_applications(
    status_filter: ApplicationStatus | None = Query(default=None, alias="status"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> list[AdminOrganizerApplicationResponse]:
    stmt = select(OrganizerApplication, User).join(
        User, OrganizerApplication.user_id == User.id
    )
    if status_filter is not None:
        stmt = stmt.where(OrganizerApplication.status == status_filter)
    stmt = (
        stmt.order_by(
            OrganizerApplication.submitted_at.desc(),
            OrganizerApplication.id.desc(),
        )
        .offset(skip)
        .limit(limit)
    )
    rows = db.execute(stmt).all()
    return [
        _to_admin_application_response(application, applicant)
        for application, applicant in rows
    ]


@router.post(
    "/admin/organizer-applications/{application_id}/approve",
    response_model=AdminOrganizerApplicationResponse,
)
def approve_organizer_application(
    application_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> AdminOrganizerApplicationResponse:
    application = _get_locked_pending_application(db, application_id)

    applicant = db.scalar(
        select(User).where(User.id == application.user_id).with_for_update()
    )
    if applicant is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Applicant user not found",
        )
    if applicant.role == "ADMIN":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Admin accounts cannot be modified through organizer approval",
        )
    if applicant.role != "USER":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only regular users can be promoted to organizer",
        )

    applicant.role = "ORGANIZER"
    application.status = "APPROVED"
    application.reviewed_at = datetime.now(timezone.utc)
    application.reviewed_by = admin_user.id

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(application)
    db.refresh(applicant)
    return _to_admin_application_response(application, applicant)


@router.post(
    "/admin/organizer-applications/{application_id}/reject",
    response_model=AdminOrganizerApplicationResponse,
)
def reject_organizer_application(
    application_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> AdminOrganizerApplicationResponse:
    application = _get_locked_pending_application(db, application_id)

    applicant = db.scalar(select(User).where(User.id == application.user_id))
    if applicant is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Applicant user not found",
        )

    application.status = "REJECTED"
    application.reviewed_at = datetime.now(timezone.utc)
    application.reviewed_by = admin_user.id

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(application)
    return _to_admin_application_response(application, applicant)


@router.get(
    "/admin/organizers",
    response_model=list[OrganizerSummaryResponse],
)
def list_organizers(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> list[OrganizerSummaryResponse]:
    organizers = list(
        db.scalars(
            select(User)
            .where(User.role == "ORGANIZER")
            .order_by(User.id.asc())
            .offset(skip)
            .limit(limit)
        ).all()
    )
    if not organizers:
        return []

    organizer_ids = [org.id for org in organizers]
    approved_apps = db.scalars(
        select(OrganizerApplication)
        .where(
            OrganizerApplication.user_id.in_(organizer_ids),
            OrganizerApplication.status == "APPROVED",
        )
        .order_by(
            OrganizerApplication.reviewed_at.desc(),
            OrganizerApplication.id.desc(),
        )
    ).all()

    latest_app_by_user: dict[int, OrganizerApplication] = {}
    for app_row in approved_apps:
        if app_row.user_id not in latest_app_by_user:
            latest_app_by_user[app_row.user_id] = app_row

    results: list[OrganizerSummaryResponse] = []
    for org in organizers:
        approved_app = latest_app_by_user.get(org.id)
        results.append(
            OrganizerSummaryResponse(
                id=org.id,
                name=org.name,
                email=org.email,
                role=org.role,
                created_at=org.created_at,
                organization_name=approved_app.organization_name if approved_app else None,
                event_type=approved_app.event_type if approved_app else None,
                approved_at=approved_app.reviewed_at if approved_app else None,
            )
        )
    return results


@router.post(
    "/admin/organizers/{user_id}/revoke",
    response_model=OrganizerRevokeResponse,
)
def revoke_organizer(
    user_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> OrganizerRevokeResponse:
    if user_id == admin_user.id:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Administrators cannot revoke their own privileges",
        )

    target_user = db.scalar(
        select(User).where(User.id == user_id).with_for_update()
    )
    if target_user is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    if target_user.role == "ADMIN":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Admin privileges cannot be revoked",
        )
    if target_user.role != "ORGANIZER":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User does not currently have organizer privileges",
        )

    target_user.role = "USER"
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(target_user)
    return OrganizerRevokeResponse(
        id=target_user.id,
        name=target_user.name,
        email=target_user.email,
        role=target_user.role,
        message="Organizer privileges revoked",
    )
