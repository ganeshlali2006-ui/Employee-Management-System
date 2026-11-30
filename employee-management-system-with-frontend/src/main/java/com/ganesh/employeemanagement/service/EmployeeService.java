package com.ganesh.employeemanagement.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ganesh.employeemanagement.entity.Employee;
import com.ganesh.employeemanagement.exception.ResourceNotFoundException;
import com.ganesh.employeemanagement.repository.EmployeeRepository;

@Service
@Transactional
public class EmployeeService {

    private final EmployeeRepository employeeRepository;

    public EmployeeService(EmployeeRepository employeeRepository) {
        this.employeeRepository = employeeRepository;
    }

    public Employee addEmployee(Employee employee) {
        employee.setEmpNo(null);
        return employeeRepository.save(employee);
    }

    @Transactional(readOnly = true)
    public List<Employee> getAllEmployees() {
        return employeeRepository.findAll();
    }

    @Transactional(readOnly = true)
    public Employee getEmployeeById(Integer empNo) {
        return employeeRepository.findById(empNo)
                .orElseThrow(() -> new ResourceNotFoundException("Employee not found with employee number: " + empNo));
    }

    public Employee updateEmployee(Integer empNo, Employee employeeDetails) {
        Employee existing = getEmployeeById(empNo);
        existing.setEmpName(employeeDetails.getEmpName());
        existing.setDoj(employeeDetails.getDoj());
        existing.setGender(employeeDetails.getGender());
        existing.setBsalary(employeeDetails.getBsalary());
        return employeeRepository.save(existing);
    }

    public void deleteEmployee(Integer empNo) {
        Employee employee = getEmployeeById(empNo);
        employeeRepository.delete(employee);
    }

    @Transactional(readOnly = true)
    public List<Employee> searchByNamePrefix(String letter) {
        if (letter == null || letter.isBlank()) {
            throw new IllegalArgumentException("The letter query parameter is required");
        }
        return employeeRepository.findByEmpNameStartingWithIgnoreCase(letter.trim());
    }

    @Transactional(readOnly = true)
    public List<Employee> findByExperience(int years) {
        if (years < 0) {
            throw new IllegalArgumentException("Years must be zero or greater");
        }
        LocalDate cutoffDate = LocalDate.now().minusYears(years);
        return employeeRepository.findByDojBefore(cutoffDate);
    }

    @Transactional(readOnly = true)
    public List<Employee> findByMinimumSalary(BigDecimal minSalary) {
        if (minSalary == null || minSalary.signum() < 0) {
            throw new IllegalArgumentException("Minimum salary must be zero or greater");
        }
        return employeeRepository.findByBsalaryGreaterThanEqual(minSalary);
    }
}
