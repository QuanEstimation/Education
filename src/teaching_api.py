"""JSON interfaces for the teaching UI; does not change research algorithms."""

from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from teaching_model import evaluate, experiments


router = APIRouter(prefix="/api/teaching", tags=["single-qubit teaching"])


class ExperimentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    alpha_deg: float = Field(default=90, ge=0, le=180, allow_inf_nan=False)


class SampleRequest(ExperimentRequest):
    phase_deg: float = Field(default=45, ge=0, le=360, allow_inf_nan=False)
    basis: Literal["X", "Y", "Z"] = "X"
    count: int = Field(default=100, ge=1, le=10000, strict=True)
    token: str | None = Field(default=None, min_length=16, max_length=128)


class RevealRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=16, max_length=128)
    guess_deg: float = Field(ge=0, le=360, allow_inf_nan=False)


@router.get("/health")
def health():
    return {"status": "ok", "module": "single-qubit phase teaching", "research_path": "/research"}


@router.get("/state")
def state(
    phase_deg: float = Query(default=45, ge=0, le=360, allow_inf_nan=False),
    alpha_deg: float = Query(default=90, ge=0, le=180, allow_inf_nan=False),
    basis: Literal["X", "Y", "Z"] = "X",
    trials: int = Query(default=100, ge=1, le=10000),
):
    return evaluate(phase_deg, alpha_deg, basis, trials)


@router.post("/experiment")
def new_experiment(request: ExperimentRequest):
    return experiments.create(request.alpha_deg)


@router.post("/sample")
def sample(request: SampleRequest):
    try:
        return experiments.sample(request.basis, request.count, phase_deg=request.phase_deg,
                                  alpha_deg=request.alpha_deg, token=request.token)
    except KeyError as error:
        raise HTTPException(status_code=410, detail=error.args[0]) from error


@router.post("/reveal")
def reveal(request: RevealRequest):
    try:
        return experiments.reveal(request.token, request.guess_deg)
    except KeyError as error:
        raise HTTPException(status_code=410, detail=error.args[0]) from error
