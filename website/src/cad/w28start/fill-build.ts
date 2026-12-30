/** Skutečná stavba modelu do náhrady pro ostatní moduly výpočetního vlákna (late-build.ts). */
import "./fill-replicad";
import * as real from "../build";
import { fill } from "./late-build";

fill(real);
