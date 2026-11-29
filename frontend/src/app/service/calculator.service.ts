import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';

export interface ArbolEntrada {
  dap_cm: number;
  height_m: number;
}

export interface CrearPlantacionRequest {
  dis_arboles_fila: number;
  dis_arboles_entre_fila: number;
  cantidad_arboles: number;
}

export interface CrearMedicionRequest {
  fecha: string;
  edad: number;
  arboles: ArbolEntrada[];
}

export interface PlantacionBackend {
  id_plantacion: number;
  dis_arboles_fila: number;
  dis_arboles_entre_fila: number;
  cantidad_arboles: number;
  tamano_parcela: number;
  radio_parcela: number;
}

export interface MedicionResumenBackend {
  id_medicion: number;
  fecha: string;
  edad: number;
  dap_cm_media: number;
  height_m_media: number;
  altura_dominante: number | null;
  arboles_ha: number | null;
  basal_ha: number | null;
  volumen_total_cc_ha: number | null;
  volumen_total_sc_ha: number | null;
  volumen_maderable_cc_ha: number | null;
  volumen_maderable_sc_ha: number | null;
  biomasa_aerea_total_ha: number | null;
  biomasa_raiz_ha: number | null;
  biomasa_total_ha: number | null;
  captacion_bosque: number | null;
  indice_sitio: number | null;
  dias: number | null;
  captacion_diaria: number | null;
  emision_diaria: number | null;
  punto_equilibrio: number | null;
}

export interface ResumenPlantacionResponse {
  id_plantacion: number;
  tamano_parcela: number;
  radio_parcela: number;
  cantidad_arboles: number;
  mediciones: MedicionResumenBackend[];
}

export interface MedicionHistorialItem extends MedicionResumenBackend {
  id_plantacion: number;
  tamano_parcela: number;
  radio_parcela: number;
  cantidad_arboles: number;
}

export interface ArbolMedidoBackend {
  id_arbol_medido: number;
  numero_arbol: number | null;
  dap_cm: number | null;
  height_m: number | null;
  basal_area: number | null;
  volumen_total_cc: number | null;
  volumen_total_sc: number | null;
  volumen_maderable_cc: number | null;
  volumen_maderable_sc: number | null;
  biomasa_aerea_total: number | null;
  biomasa_raiz: number | null;
  biomasa_total: number | null;
}

export interface ArbolesMedicionResponse {
  id_medicion: number;
  arboles: ArbolMedidoBackend[];
}

@Injectable({
  providedIn: 'root',
})
export class CalculatorService {
  private readonly apiUrl = 'http://127.0.0.1:8000/api/v1';
  private knownPlantacionIds = new Set<number>();

  constructor(private http: HttpClient) {}

  private registrarId(id: number): void {
    if (Number.isFinite(id) && id > 0) {
      this.knownPlantacionIds.add(id);
    }
  }

  crearPlantacion(
    payload: CrearPlantacionRequest,
  ): Observable<{ exito: boolean; plantacion: PlantacionBackend }> {
    return this.http
      .post<{
        exito: boolean;
        plantacion: PlantacionBackend;
      }>(`${this.apiUrl}/plantaciones/`, payload)
      .pipe(
        tap((res) => {
          if (res?.plantacion?.id_plantacion) {
            this.registrarId(res.plantacion.id_plantacion);
          }
        }),
      );
  }

  crearMedicion(
    plantacionId: number,
    payload: CrearMedicionRequest,
  ): Observable<{ exito: boolean; id_medicion: number; arboles_guardados: number }> {
    this.registrarId(plantacionId);
    return this.http.post<{ exito: boolean; id_medicion: number; arboles_guardados: number }>(
      `${this.apiUrl}/plantaciones/${plantacionId}/mediciones/`,
      payload,
    );
  }

  crearPlantacionYMedicion(
    plantacionPayload: CrearPlantacionRequest,
    medicionPayload: CrearMedicionRequest,
  ): Observable<{ plantacionId: number; id_medicion: number; arboles_guardados: number }> {
    return this.crearPlantacion(plantacionPayload).pipe(
      switchMap((resPlantacion) => {
        const plantacionId = resPlantacion.plantacion.id_plantacion;
        return this.crearMedicion(plantacionId, medicionPayload).pipe(
          map((resMedicion) => ({
            plantacionId,
            id_medicion: resMedicion.id_medicion,
            arboles_guardados: resMedicion.arboles_guardados,
          })),
        );
      }),
    );
  }

  getResumenPlantacion(plantacionId: number): Observable<ResumenPlantacionResponse> {
    return this.http
      .get<ResumenPlantacionResponse>(`${this.apiUrl}/plantaciones/${plantacionId}/resumen/`)
      .pipe(tap((res) => this.registrarId(res.id_plantacion)));
  }

  private consultarSecuencial(
    currentId: number,
    maxConocido: number,
    acumulado: ResumenPlantacionResponse[],
  ): Observable<ResumenPlantacionResponse[]> {
    return this.getResumenPlantacion(currentId).pipe(
      switchMap((res) => {
        acumulado.push(res);
        const siguiente = currentId + 1;
        if (siguiente <= Math.max(maxConocido, siguiente)) {
          return this.consultarSecuencial(siguiente, Math.max(maxConocido, siguiente), acumulado);
        }
        return of(acumulado);
      }),
      catchError((err) => {
        // Si no existe ese ID pero conocemos un ID mayor (por huecos), seguimos hasta maxConocido
        if (err?.status === 404 && currentId < maxConocido) {
          return this.consultarSecuencial(currentId + 1, maxConocido, acumulado);
        }
        return of(acumulado);
      }),
    );
  }

  /** Trae todas las mediciones de todas las plantaciones existentes, ordenadas de la más nueva a la más vieja. */
  getTodasLasMediciones(): Observable<MedicionHistorialItem[]> {
    const maxConocido =
      this.knownPlantacionIds.size > 0 ? Math.max(...Array.from(this.knownPlantacionIds)) : 1;

    return this.consultarSecuencial(1, maxConocido, []).pipe(
      map((resumenes) => {
        const todas: MedicionHistorialItem[] = [];
        for (const res of resumenes) {
          if (!res || !Array.isArray(res.mediciones)) continue;
          for (const med of res.mediciones) {
            todas.push({
              ...med,
              id_plantacion: res.id_plantacion,
              tamano_parcela: res.tamano_parcela,
              radio_parcela: res.radio_parcela,
              cantidad_arboles: res.cantidad_arboles,
            });
          }
        }
        return todas.sort((a, b) => b.id_medicion - a.id_medicion);
      }),
    );
  }

  getArbolesDeMedicion(medicionId: number): Observable<ArbolMedidoBackend[]> {
    return this.http
      .get<ArbolesMedicionResponse>(`${this.apiUrl}/mediciones/${medicionId}/arboles/`)
      .pipe(map((res) => res.arboles || []));
  }
}
