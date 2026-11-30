package com.ganesh.employeemanagement.controller;

import java.math.BigDecimal;
import java.util.List;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ganesh.employeemanagement.entity.Employee;
import com.ganesh.employeemanagement.service.EmployeeService;

@RestController
@RequestMapping("/api/v1/employees")
public class EmployeeController {

    private final EmployeeService employeeService;

    public EmployeeController(EmployeeService employeeService) {
        this.employeeService = employeeService;
    }

    @PostMapping
    public ResponseEntity<Employee> addEmployee(@Valid @RequestBody Employee employee) {
        return ResponseEntity.status(HttpStatus.CREATED).body(employeeService.addEmployee(employee));
    }

    @GetMapping
    public ResponseEntity<List<Employee>> getAllEmployees() {
        return ResponseEntity.ok(employeeService.getAllEmployees());
    }

    @GetMapping("/{empNo}")
    public ResponseEntity<Employee> getEmployeeById(@PathVariable Integer empNo) {
        return ResponseEntity.ok(employeeService.getEmployeeById(empNo));
    }

    @PutMapping("/{empNo}")
    public ResponseEntity<Employee> updateEmployee(@PathVariable Integer empNo,
            @Valid @RequestBody Employee employee) {
        return ResponseEntity.ok(employeeService.updateEmployee(empNo, employee));
    }

    @DeleteMapping("/{empNo}")
    public ResponseEntity<Void> deleteEmployee(@PathVariable Integer empNo) {
        employeeService.deleteEmployee(empNo);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/reports/prefix")
    public ResponseEntity<List<Employee>> searchByPrefix(@RequestParam String letter) {
        return ResponseEntity.ok(employeeService.searchByNamePrefix(letter));
    }

    @GetMapping("/reports/experience")
    public ResponseEntity<List<Employee>> findByExperience(@RequestParam int years) {
        return ResponseEntity.ok(employeeService.findByExperience(years));
    }

    @GetMapping("/reports/salary")
    public ResponseEntity<List<Employee>> findBySalary(@RequestParam BigDecimal minSalary) {
        return ResponseEntity.ok(employeeService.findByMinimumSalary(minSalary));
    }
}
