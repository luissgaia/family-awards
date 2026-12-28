import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleAlert, Image as ImageIcon, LoaderCircle, RefreshCw, RotateCcw, Star } from 'lucide-react';
import type { AdminPersonStatus, AdminResultsResponse } from '../../shared/types';
import { Avatar } from './Avatar';
import { ApiError, api } from '../lib/api';
import {
  buildPresentationSlides,
  createEmptyOverrides,
  DEFAULT_FINAL_IMAGE,
  nomineeImageKey,
  readPresentationImageOverrides,
  resolveFinalImage,
  savePresentationImageOverrides,
  type AutoNomineeConfig,
  type ChoiceSlide,
  type MessagesSlide,
  type OpenSlide,
  type PresentationImageOverrides,
} from '../lib/presentation';

interface AdminPresentationImagesProps {
  token: string;
  onExpired: () => void;
}

function setOverrideValue(
  overrides: PresentationImageOverrides,
  kind: 'questions' | 'nominees',
  key: string,
  value: string,
): PresentationImageOverrides {
  const nextMap = { ...overrides[kind] };
  if (value.trim().length === 0) {
    delete nextMap[key];
  } else {
    nextMap[key] = value;
  }
  return { ...overrides, [kind]: nextMap };
}

function QuestionCardHeader({
  slide,
  extra,
}: {
  slide: Pick<ChoiceSlide | OpenSlide | MessagesSlide, 'number' | 'category' | 'title' | 'description'>;
  extra?: string;
}) {
  return (
    <header className="presentation-config-question__head">
      <span className="presentation-config-question__number" aria-hidden="true">
        {String(slide.number).padStart(2, '0')}
      </span>
      <div className="presentation-config-question__heading">
        <span className="presentation-config-question__eyebrow">
          {slide.category} {extra ? `· ${extra}` : ''}
        </span>
        <h3>{slide.title}</h3>
        <p>{slide.description}</p>
      </div>
    </header>
  );
}

function AutoNomineeSelector({
  autoFill,
  kind,
  isCustomized,
  onChange,
  onReset,
}: {
  autoFill: AutoNomineeConfig;
  kind: 'choice' | 'open';
  isCustomized: boolean;
  onChange: (ids: string[]) => void;
  onReset: () => void;
}) {
  const isOpen = kind === 'open';
  const slots = Math.min(2, autoFill.candidates.length);
  const selectedCount = autoFill.selectedIds.length;
  const changeSlot = (slot: number, value: string) => {
    const next = [...autoFill.selectedIds];
    const otherSlot = slot === 0 ? 1 : 0;
    if (otherSlot < slots && next[otherSlot] === value) {
      next[otherSlot] = next[slot] ?? '';
    }
    next[slot] = value;
    onChange(next.filter(Boolean));
  };

  return (
    <div className="presentation-config-autofill">
      <div className="presentation-config-autofill__head">
        <div>
          <strong>{isOpen ? 'Postulaciones adicionales' : 'Nominados adicionales'}</strong>
          <p>
            Solo {isOpen ? 'una postulación tiene' : 'un nominado tiene'} votos en esta categoría.
            La app eligió {selectedCount}{' '}
            {isOpen
              ? `${selectedCount === 1 ? 'postulación adicional' : 'postulaciones adicionales'}`
              : `${selectedCount === 1 ? 'nominado adicional' : 'nominados adicionales'}`}
            ; puedes {isOpen ? 'cambiarlas' : 'cambiarlos'} aquí.
          </p>
        </div>
        {isCustomized ? (
          <button
            type="button"
            className="btn btn--quiet btn--small presentation-config-reset"
            onClick={onReset}
            title="Volver a la selección automática"
          >
            <RotateCcw size={14} aria-hidden="true" />
            Usar automáticos
          </button>
        ) : null}
      </div>
      <div className="presentation-config-autofill__selects">
        {Array.from({ length: slots }, (_, slot) => {
          const selectedId = autoFill.selectedIds[slot] ?? '';
          const otherId = autoFill.selectedIds[slot === 0 ? 1 : 0] ?? '';
          const itemLabel = isOpen ? 'Postulación adicional' : 'Nominado adicional';
          return (
            <label key={slot} className="presentation-config-autofill__field">
              <span>
                {itemLabel} {slot + 1}
              </span>
              <select
                value={selectedId}
                onChange={(event) => changeSlot(slot, event.target.value)}
              >
                {autoFill.candidates.map((candidate) => (
                  <option
                    key={candidate.id}
                    value={candidate.id}
                    disabled={candidate.id === otherId}
                  >
                    {candidate.label}
                    {candidate.alias ? ` «${candidate.alias}»` : ''}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function QuestionImageField({
  inputId,
  value,
  previewSrc,
  label = 'Imagen de la pregunta / categoría',
  onChange,
  onReset,
}: {
  inputId: string;
  value: string;
  previewSrc: string;
  label?: string;
  onChange: (value: string) => void;
  onReset: () => void;
}) {
  return (
    <div className="presentation-config-image-field presentation-config-image-field--question">
      <img
        className="presentation-config-image-field__preview"
        src={previewSrc}
        alt=""
        loading="lazy"
      />
      <div className="presentation-config-image-field__body">
        <label className="presentation-config-image-field__label" htmlFor={inputId}>
          <ImageIcon size={14} aria-hidden="true" />
          {label}
          {value.trim() ? <span className="presentation-config-badge">URL personalizada</span> : null}
        </label>
        <div className="presentation-config-url-row">
          <input
            id={inputId}
            type="url"
            className="presentation-config-url-row__input"
            value={value}
            placeholder="Pega una URL de imagen (https://…)"
            onChange={(event) => onChange(event.target.value)}
          />
          {value.trim() ? (
            <button
              type="button"
              className="btn btn--quiet btn--small presentation-config-reset"
              onClick={onReset}
              title="Volver a la imagen predeterminada"
            >
              <RotateCcw size={14} aria-hidden="true" />
              Restablecer
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function AdminPresentationImages({
  token,
  onExpired,
}: AdminPresentationImagesProps) {
  const [results, setResults] = useState<AdminResultsResponse | null>(null);
  const [people, setPeople] = useState<AdminPersonStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [overrides, setOverrides] = useState<PresentationImageOverrides>(() => {
    const stored = readPresentationImageOverrides();
    return stored ?? createEmptyOverrides();
  });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([api.adminResults(token), api.adminOverview(token)])
      .then(([nextResults, overview]) => {
        if (cancelled) return;
        setPeople(overview.people);
        setResults(nextResults);
      })
      .catch((caught) => {
        if (cancelled) return;
        if (caught instanceof ApiError && caught.status === 401) {
          onExpired();
          return;
        }
        setError(
          caught instanceof Error
            ? caught.message
            : 'No pudimos cargar las preguntas para configurar sus imágenes.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, reloadKey, onExpired]);

  const photoByPerson = useMemo(
    () => new Map(people.map((person) => [person.id, person.photoUrl])),
    [people],
  );

  const slides = useMemo(
    () => (results ? buildPresentationSlides(results, overrides) : []),
    [results, overrides],
  );

  const configSlides = useMemo(
    () =>
      slides.filter(
        (slide): slide is ChoiceSlide | OpenSlide | MessagesSlide =>
          slide.kind === 'messages' ||
          ((slide.kind === 'choice' || slide.kind === 'open') && slide.stage === 'nominees'),
      ),
    [slides],
  );

  const finalImage = resolveFinalImage(overrides);

  const updateOverride = useCallback(
    (kind: 'questions' | 'nominees', key: string, value: string) => {
      setOverrides((current) => {
        const next = setOverrideValue(current, kind, key, value);
        savePresentationImageOverrides(next);
        return next;
      });
    },
    [],
  );

  const clearOverride = useCallback((kind: 'questions' | 'nominees', key: string) => {
    setOverrides((current) => {
      const next = setOverrideValue(current, kind, key, '');
      savePresentationImageOverrides(next);
      return next;
    });
  }, []);

  const updateAutoNominees = useCallback((questionId: string, ids: string[] | null) => {
    setOverrides((current) => {
      const nextMap = { ...current.autoNominees };
      if (!ids || ids.length === 0) {
        delete nextMap[questionId];
      } else {
        nextMap[questionId] = ids;
      }
      const next = { ...current, autoNominees: nextMap };
      savePresentationImageOverrides(next);
      return next;
    });
  }, []);

  const updateFinalImage = useCallback((value: string) => {
    setOverrides((current) => {
      const next = { ...current, finalImage: value };
      savePresentationImageOverrides(next);
      return next;
    });
  }, []);

  if (loading && !results) {
    return (
      <section className="admin-section presentation-config" aria-label="Imágenes de la presentación">
        <div className="admin-state" role="status" aria-live="polite">
          <LoaderCircle size={28} className="spin" aria-hidden="true" />
          <h2>Cargando preguntas y nominados…</h2>
          <p>Estamos reuniendo las imágenes que se mostrarán en la presentación.</p>
        </div>
      </section>
    );
  }

  if (!results) {
    return (
      <section className="admin-section presentation-config" aria-label="Imágenes de la presentación">
        <div className="admin-state admin-state--error" role="alert">
          <span className="admin-state__icon" aria-hidden="true">
            <CircleAlert size={26} />
          </span>
          <h2>No pudimos cargar la configuración</h2>
          <p>{error ?? 'Ocurrió un problema de conexión. Inténtalo de nuevo.'}</p>
          <div className="admin-state__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              <RefreshCw size={16} aria-hidden="true" />
              Reintentar
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="admin-section presentation-config" aria-label="Imágenes de la presentación">
      <div className="presentation-config__intro">
        <div>
          <span className="eyebrow eyebrow--berry">Presentación</span>
          <h2 className="presentation-config__title">Preguntas, nominados e imágenes</h2>
          <p className="presentation-config__lead">
            Estas son las preguntas y los nominados que se mostrarán en la presentación, con la
            imagen actual de cada uno, además de la imagen del slide final. Puedes reemplazar
            cualquier imagen pegando una URL; el cambio se guarda en este navegador para la vista
            local.
          </p>
        </div>
        <div className="presentation-config__summary">
          <span>
            <strong>{configSlides.filter((slide) => slide.kind !== 'messages').length}</strong>{' '}
            preguntas con votos
          </span>
          <span>
            <strong>
              {configSlides
                .filter((slide) => slide.kind === 'open')
                .reduce((sum, slide) => sum + slide.votedOptions.length, 0)}
            </strong>{' '}
            postulaciones con votos
          </span>
          <span>
            <strong>1</strong> slide final
          </span>
        </div>
      </div>

      <div className="presentation-config__notice">
        <ImageIcon size={17} aria-hidden="true" />
        <p>
          Solo se incluyen las opciones y postulaciones con al menos un voto, más los adicionales
          automáticos cuando hay uno solo votado. Las imágenes personalizadas se aplican a la
          presentación de este navegador; deja el campo vacío o pulsa «Restablecer» para volver a la
          imagen predeterminada.
        </p>
      </div>

      <div className="presentation-config__list">
        {configSlides.map((slide) => {
          if (slide.kind === 'messages') {
            return (
              <article
                key={slide.questionId}
                className="presentation-config-question presentation-config-question--messages"
                data-question-id={slide.questionId}
              >
                <QuestionCardHeader slide={slide} extra="Cartas" />
                <p className="presentation-config-question__note">
                  Esta pregunta se muestra como un saco de Santa con cartas. Cada carta usa la foto
                  de perfil o el placeholder de quien escribió el mensaje
                  {slide.messages.length > 0
                    ? ` (${slide.messages.length} ${slide.messages.length === 1 ? 'carta' : 'cartas'}).`
                    : ' (todavía no hay mensajes).'}
                </p>
              </article>
            );
          }

          const questionCustom = overrides.questions[slide.questionId] ?? '';

          return (
            <article
              key={slide.questionId}
              className="presentation-config-question"
              data-question-id={slide.questionId}
            >
              <QuestionCardHeader
                slide={slide}
                extra={slide.kind === 'open' ? 'Postulación' : 'Opción'}
              />

              <QuestionImageField
                inputId={`presentation-image-question-${slide.questionId}`}
                value={questionCustom}
                previewSrc={slide.image}
                onChange={(value) => updateOverride('questions', slide.questionId, value)}
                onReset={() => clearOverride('questions', slide.questionId)}
              />

              {slide.kind === 'choice' ? (
                <div className="presentation-config-nominees">
                  <span className="presentation-config-nominees__label">
                    Nominados de la presentación
                  </span>
                  {slide.autoFill ? (
                    <AutoNomineeSelector
                      autoFill={slide.autoFill}
                      kind="choice"
                      isCustomized={Boolean(overrides.autoNominees[slide.questionId]?.length)}
                      onChange={(ids) => updateAutoNominees(slide.questionId, ids)}
                      onReset={() => updateAutoNominees(slide.questionId, null)}
                    />
                  ) : null}
                  <div className="presentation-config-nominee-grid">
                    {slide.nominees.map((nominee) => {
                      const key = nomineeImageKey(slide.questionId, nominee.id);
                      const custom = overrides.nominees[key] ?? '';
                      const uploadedPhoto = photoByPerson.get(nominee.id) ?? null;
                      const isWinner = slide.winners.some((winner) => winner.id === nominee.id);
                      const sourceLabel = custom.trim()
                        ? 'URL personalizada'
                        : uploadedPhoto
                          ? 'Foto de perfil'
                          : 'Placeholder (iniciales)';
                      return (
                        <div
                          key={nominee.id}
                          className={`presentation-config-nominee${isWinner ? ' is-winner' : ''}`}
                          data-option-id={nominee.id}
                        >
                          <div className="presentation-config-nominee__preview">
                            {nominee.imageOverride ? (
                              <img
                                src={nominee.imageOverride}
                                alt={`Imagen de ${nominee.label}`}
                                loading="lazy"
                              />
                            ) : (
                              <Avatar
                                name={nominee.label}
                                id={nominee.id}
                                size="lg"
                                photoUrl={uploadedPhoto}
                              />
                            )}
                          </div>
                          <div className="presentation-config-nominee__body">
                            <div className="presentation-config-nominee__title">
                              <strong>{nominee.label}</strong>
                              {isWinner ? (
                                <span className="presentation-config-nominee__winner">
                                  <Star size={11} fill="currentColor" aria-hidden="true" />
                                  Ganador
                                </span>
                              ) : null}
                              {nominee.autoSelected ? (
                                <span className="presentation-config-nominee__auto">
                                  Adicional
                                </span>
                              ) : null}
                            </div>
                            {nominee.alias ? (
                              <span className="presentation-config-nominee__alias">
                                «{nominee.alias}»
                              </span>
                            ) : null}
                            <span className="presentation-config-nominee__source">
                              {sourceLabel}
                            </span>
                            <label className="presentation-config-url">
                              <span className="sr-only">
                                URL de imagen para {nominee.label}
                              </span>
                              <input
                                type="url"
                                className="presentation-config-url-row__input"
                                value={custom}
                                placeholder="Pega una URL de imagen (https://…)"
                                onChange={(event) =>
                                  updateOverride('nominees', key, event.target.value)
                                }
                              />
                              {custom.trim() ? (
                                <button
                                  type="button"
                                  className="btn btn--quiet btn--small presentation-config-reset"
                                  onClick={() => clearOverride('nominees', key)}
                                  title="Volver a la imagen predeterminada"
                                >
                                  <RotateCcw size={14} aria-hidden="true" />
                                  Restablecer
                                </button>
                              ) : null}
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {slide.kind === 'open' ? (
                <div className="presentation-config-nominees">
                  <span className="presentation-config-nominees__label">
                    Postulaciones de la presentación · collage
                  </span>
                  {slide.autoFill ? (
                    <AutoNomineeSelector
                      autoFill={slide.autoFill}
                      kind="open"
                      isCustomized={Boolean(overrides.autoNominees[slide.questionId]?.length)}
                      onChange={(ids) => updateAutoNominees(slide.questionId, ids)}
                      onReset={() => updateAutoNominees(slide.questionId, null)}
                    />
                  ) : null}
                  <div className="presentation-config-postulation-grid">
                    {slide.nominees.map((option) => {
                      const key = nomineeImageKey(slide.questionId, option.optionId);
                      const custom = overrides.nominees[key] ?? '';
                      const isWinner = slide.winners.some(
                        (winner) => winner.optionId === option.optionId,
                      );
                      return (
                        <div
                          key={option.optionId}
                          className={`presentation-config-postulation${isWinner ? ' is-winner' : ''}`}
                          data-option-id={option.optionId}
                        >
                          <div className="presentation-config-postulation__preview">
                            <img
                              src={option.image}
                              alt={`Imagen de la postulación: ${option.text}`}
                              loading="lazy"
                            />
                            {isWinner ? (
                              <span className="presentation-config-postulation__star">
                                <Star size={13} fill="currentColor" aria-hidden="true" />
                                Ganadora
                              </span>
                            ) : null}
                          </div>
                          <div className="presentation-config-postulation__body">
                            <div className="presentation-config-postulation__title">
                              <p className="presentation-config-postulation__text">
                                “{option.text}”
                              </p>
                              {option.autoSelected ? (
                                <span className="presentation-config-nominee__auto">
                                  Adicional
                                </span>
                              ) : null}
                            </div>
                            <span className="presentation-config-nominee__source">
                              {custom.trim() ? 'URL personalizada' : 'Imagen predeterminada'}
                            </span>
                            <label className="presentation-config-url">
                              <span className="sr-only">
                                URL de imagen para la postulación {option.text}
                              </span>
                              <input
                                type="url"
                                className="presentation-config-url-row__input"
                                value={custom}
                                placeholder="Pega una URL de imagen (https://…)"
                                onChange={(event) =>
                                  updateOverride('nominees', key, event.target.value)
                                }
                              />
                              {custom.trim() ? (
                                <button
                                  type="button"
                                  className="btn btn--quiet btn--small presentation-config-reset"
                                  onClick={() => clearOverride('nominees', key)}
                                  title="Volver a la imagen predeterminada"
                                >
                                  <RotateCcw size={14} aria-hidden="true" />
                                  Restablecer
                                </button>
                              ) : null}
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}

        <article
          className="presentation-config-question presentation-config-question--final"
          data-slide-id="final"
        >
          <header className="presentation-config-question__head">
            <span
              className="presentation-config-question__number presentation-config-question__number--final"
              aria-hidden="true"
            >
              FIN
            </span>
            <div className="presentation-config-question__heading">
              <span className="presentation-config-question__eyebrow">Cierre</span>
              <h3>Slide final</h3>
              <p>Imagen que se muestra al terminar la presentación.</p>
            </div>
          </header>
          <QuestionImageField
            inputId="presentation-image-final"
            label="Imagen del slide final"
            value={overrides.finalImage}
            previewSrc={finalImage}
            onChange={updateFinalImage}
            onReset={() => updateFinalImage('')}
          />
          <p className="presentation-config-question__note">
            Imagen predeterminada: <code>{DEFAULT_FINAL_IMAGE}</code>
          </p>
        </article>
      </div>
    </section>
  );
}
