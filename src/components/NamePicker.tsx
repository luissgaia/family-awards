import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CircleAlert, LoaderCircle, Search, X } from 'lucide-react';
import { PEOPLE } from '../../shared/people';
import { ApiError, api } from '../lib/api';
import { Avatar } from './Avatar';

interface NamePickerProps {
  variant?: 'landing' | 'page';
  autoFocus?: boolean;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Selector de nombre para el link general. Al elegir una persona se obtiene
 * su sesión de votante y se abre su papeleta.
 */
export function NamePicker({ variant = 'landing', autoFocus = false }: NamePickerProps) {
  const navigate = useNavigate();
  const inputId = useId();
  const [query, setQuery] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [people, setPeople] = useState<Array<{ id: string; name: string; photoUrl: string | null }>>(
    () => PEOPLE.map((person) => ({ id: person.id, name: person.name, photoUrl: null })),
  );

  useEffect(() => {
    let cancelled = false;
    void api
      .getPeople()
      .then((response) => {
        if (cancelled) return;
        if (Array.isArray(response.people) && response.people.length > 0) {
          setPeople(response.people);
        }
      })
      .catch(() => {
        // Si falla la carga de fotos, se conservan las iniciales.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredPeople = useMemo(() => {
    const normalized = normalizeSearch(query);
    if (!normalized) return people;
    return people.filter((person) => normalizeSearch(person.name).includes(normalized));
  }, [query, people]);

  async function choosePerson(personId: string) {
    if (pendingId) return;
    setPendingId(personId);
    setError(null);
    try {
      const session = await api.selectPerson(personId);
      navigate(`/v/${session.token}`);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'No pudimos abrir tu papeleta. Inténtalo de nuevo.',
      );
    } finally {
      setPendingId(null);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (filteredPeople.length === 1 && filteredPeople[0]) {
      void choosePerson(filteredPeople[0].id);
    }
  }

  return (
    <div className={`name-picker name-picker--${variant}`}>
      <form className="name-picker__search" onSubmit={handleSubmit} noValidate>
        <label className="sr-only" htmlFor={inputId}>
          Busca tu nombre
        </label>
        <div className={`name-picker__field${error ? ' has-error' : ''}`}>
          <Search size={17} aria-hidden="true" />
          <input
            id={inputId}
            type="search"
            inputMode="search"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            autoFocus={autoFocus}
            placeholder="Busca tu nombre…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              if (error) setError(null);
            }}
            aria-describedby={error ? `${inputId}-error` : `${inputId}-help`}
          />
          {query ? (
            <button
              type="button"
              className="name-picker__clear"
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda"
            >
              <X size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </form>

      <p id={`${inputId}-help`} className="name-picker__meta">
        {query.trim()
          ? `${filteredPeople.length} ${filteredPeople.length === 1 ? 'coincidencia' : 'coincidencias'}`
          : 'Elige tu nombre de la lista'}
      </p>

      {filteredPeople.length === 0 ? (
        <p className="name-picker__empty" role="status">
          No encontramos a nadie con «{query.trim()}». Revisa la ortografía o pídele a un admin que
          te ayude.
        </p>
      ) : (
        <ul className="name-picker__list" aria-label="Personas">
          {filteredPeople.map((person) => {
            const isPending = pendingId === person.id;
            return (
              <li key={person.id}>
                <button
                  type="button"
                  className={`name-picker__option${isPending ? ' is-pending' : ''}`}
                  onClick={() => void choosePerson(person.id)}
                  disabled={pendingId !== null}
                  aria-label={`Entrar como ${person.name}`}
                >
                  <Avatar
                    name={person.name}
                    id={person.id}
                    size="sm"
                    photoUrl={person.photoUrl}
                  />
                  <span className="name-picker__name">{person.name}</span>
                  {isPending ? (
                    <LoaderCircle size={16} className="spin" aria-hidden="true" />
                  ) : (
                    <ArrowRight size={16} aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {error ? (
        <p id={`${inputId}-error`} className="form-error" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
