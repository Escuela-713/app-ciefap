import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  ArbolMedidoBackend,
  CalculatorService,
  MedicionResumenBackend,
  ResumenPlantacionResponse,
} from '../../service/calculator.service';

@Component({
  selector: 'app-historial',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './historial.html',
  styleUrl: './historial.css',
})
export class HistorialComponent implements OnInit {
  resumen: ResumenPlantacionResponse | null = null;
  mediciones: MedicionResumenBackend[] = [];
  selectedMedicion: MedicionResumenBackend | null = null;
  arbolesMedicion: ArbolMedidoBackend[] = [];

  isLoading: boolean = true;
  errorMessage: string = '';

  constructor(private calculatorService: CalculatorService) {}

  ngOnInit(): void {
    this.loadRecords();
  }

  loadRecords(): void {
    const targetId = this.calculatorService.getUltimaPlantacionId() ?? 1;

    this.isLoading = true;
    this.errorMessage = '';
    this.resumen = null;
    this.mediciones = [];
    this.selectedMedicion = null;
    this.arbolesMedicion = [];

    this.calculatorService.getResumenPlantacion(targetId).subscribe({
      next: (data) => {
        this.resumen = data;
        this.mediciones = [...(data.mediciones || [])].sort(
          (a, b) => b.id_medicion - a.id_medicion,
        );
        this.isLoading = false;

        if (this.mediciones.length > 0) {
          this.selectMedicion(this.mediciones[0]);
        }
      },
      error: (err) => {
        console.error('Error al cargar historial:', err);
        if (err?.status === 404) {
          this.resumen = null;
          this.mediciones = [];
          this.errorMessage = '';
        } else {
          this.errorMessage = 'No se pudo cargar el historial desde el servidor.';
        }
        this.isLoading = false;
      },
    });
  }

  selectMedicion(medicion: MedicionResumenBackend): void {
    this.selectedMedicion = medicion;
    this.cargarArboles(medicion.id_medicion);
  }

  cargarArboles(medicionId: number): void {
    this.arbolesMedicion = [];

    this.calculatorService.getArbolesDeMedicion(medicionId).subscribe({
      next: (arboles) => {
        this.arbolesMedicion = [...arboles].sort(
          (a, b) => (a.numero_arbol ?? 0) - (b.numero_arbol ?? 0),
        );
      },
      error: (err) => {
        console.error('Error al cargar árboles de la medición:', err);
        this.arbolesMedicion = [];
      },
    });
  }

  formatNum(value: number | null | undefined, decimals = 2): string {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return '—';
    }
    return Number(value).toLocaleString('es-AR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }
}

export { HistorialComponent as Historial };
