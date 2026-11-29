import { Component } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { CalculatorService } from '../../service/calculator.service';

@Component({
  selector: 'app-calculator',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './calculator.html',
  styleUrl: './calculator.css',
})
export class CalculatorComponent {
  parcelForm: FormGroup;
  treeForm: FormGroup;
  results: any = null;
  treeList: { dap: number; altura: number }[] = [];

  // Control de límites, carga y popups
  maxArbolesPermitidos: number = 0;
  showSuccessModal: boolean = false;
  isSubmitting: boolean = false;

  // pestaña activa
  activeTab: 'parcela' | 'arboles' | 'resultados' = 'parcela';

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private calculatorService: CalculatorService,
  ) {
    this.parcelForm = this.fb.group({
      especie: ['alamo'], // valor fijo
      distanciaFila: ['', [Validators.required, Validators.min(0.01), Validators.max(50)]],
      distanciaEntreFilas: ['', [Validators.required, Validators.min(0.01), Validators.max(100)]],
      cantidadArboles: ['', [Validators.required, Validators.min(1), Validators.max(1000)]],
      edad: ['', [Validators.required, Validators.min(1), Validators.max(100)]],
    });

    this.treeForm = this.fb.group({
      dap: ['', [Validators.required, Validators.min(0.1), Validators.max(1000)]],
      altura: ['', [Validators.required, Validators.min(0.1), Validators.max(200)]],
    });
  }

  // getters
  get distanciaFila() {
    return this.parcelForm.get('distanciaFila');
  }
  get distanciaEntreFilas() {
    return this.parcelForm.get('distanciaEntreFilas');
  }
  get cantidadArboles() {
    return this.parcelForm.get('cantidadArboles');
  }
  get edad() {
    return this.parcelForm.get('edad');
  }
  get dap() {
    return this.treeForm.get('dap');
  }
  get altura() {
    return this.treeForm.get('altura');
  }

  calculateParcel(): void {
    if (this.parcelForm.valid) {
      const { cantidadArboles } = this.parcelForm.value;

      this.maxArbolesPermitidos = Number(cantidadArboles);
      this.results = {};
      this.treeList = [];
      this.activeTab = 'arboles';
    } else {
      this.parcelForm.markAllAsTouched();
    }
  }

  addTree(): void {
    if (this.treeForm.valid) {
      if (this.treeList.length >= this.maxArbolesPermitidos) {
        alert(
          `Ya has alcanzado el límite de ${this.maxArbolesPermitidos} árboles indicados en la fase 1.`,
        );
        return;
      }

      this.treeList.push({
        dap: Number(this.treeForm.value.dap),
        altura: Number(this.treeForm.value.altura),
      });
      this.treeForm.reset();
    } else {
      this.treeForm.markAllAsTouched();
    }
  }

  // Crea Plantación + Medición en el backend relacional y pasa a resultados (Fase 3)
  saveAndShowResults(): void {
    if (this.isSubmitting) return;

    if (this.treeList.length !== this.maxArbolesPermitidos) {
      alert(
        `Debes cargar exactamente ${this.maxArbolesPermitidos} árboles. Actualmente tienes ${this.treeList.length}.`,
      );
      return;
    }

    this.isSubmitting = true;

    const { distanciaFila, distanciaEntreFilas, cantidadArboles, edad } = this.parcelForm.value;
    const distFilaNum = Number(distanciaFila);
    const distEntreFilasNum = Number(distanciaEntreFilas);
    const cantArbolesNum = Number(cantidadArboles);
    const edadNum = Number(edad);

    const plantacionPayload = {
      dis_arboles_fila: distFilaNum,
      dis_arboles_entre_fila: distEntreFilasNum,
      cantidad_arboles: cantArbolesNum,
    };

    const medicionPayload = {
      fecha: new Date().toISOString().slice(0, 10),
      edad: edadNum,
      arboles: this.treeList.map((t) => ({
        dap_cm: t.dap,
        height_m: t.altura,
      })),
    };

    this.calculatorService.crearPlantacionYMedicion(plantacionPayload, medicionPayload).subscribe({
      next: ({ plantacionId }) => {
        this.calculatorService.getResumenPlantacion(plantacionId).subscribe({
          next: (resumen) => {
            const ultimaMedicion =
              resumen.mediciones && resumen.mediciones.length > 0
                ? resumen.mediciones[resumen.mediciones.length - 1]
                : null;

            this.results = {
              idPlantacion: resumen.id_plantacion,
              tamano: Number(resumen.tamano_parcela).toFixed(2),
              radio: Number(resumen.radio_parcela).toFixed(2),
              alturaDominante:
                ultimaMedicion?.altura_dominante != null
                  ? Number(ultimaMedicion.altura_dominante).toFixed(2)
                  : '-',
              indiceSitio:
                ultimaMedicion?.indice_sitio != null
                  ? Number(ultimaMedicion.indice_sitio).toFixed(2)
                  : '-',
            };

            this.isSubmitting = false;
            this.activeTab = 'resultados';
            this.showSuccessModal = true;
          },
          error: (err) => {
            console.error('Medición creada, pero falló al leer el resumen:', err);
            this.results = {
              idPlantacion: plantacionId,
              tamano: '-',
              radio: '-',
              alturaDominante: '-',
              indiceSitio: '-',
            };
            this.isSubmitting = false;
            this.activeTab = 'resultados';
            this.showSuccessModal = true;
          },
        });
      },
      error: (err) => {
        console.error('Error al guardar plantación/medición en el backend:', err);
        this.isSubmitting = false;
        alert(
          err?.error?.error ||
            'No se pudo guardar la medición en el backend. Verificá los datos y el servidor.',
        );
      },
    });
  }

  closeModal(): void {
    this.showSuccessModal = false;
  }

  goToHistory(): void {
    this.router.navigate(['/historial']);
  }
}
